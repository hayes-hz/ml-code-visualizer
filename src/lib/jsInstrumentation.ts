/**
 * Lightweight TypeScript type stripper & JavaScript loop auto-instrumentor.
 * Preserves exact line numbers so active-line highlights in Monaco stay aligned.
 */

const RESERVED_IDENTIFIERS = new Set([
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'return',
  'function',
  'const',
  'let',
  'var',
  'class',
  'new',
  'typeof',
  'instanceof',
  'in',
  'of',
  'true',
  'false',
  'null',
  'undefined',
  'Math',
  'console',
  'emit',
  'Array',
  'Object',
  'Number',
  'String',
  'Boolean',
  'JSON',
]);

/**
 * Strip common TypeScript syntax while preserving line count 1:1.
 */
export function stripTypeScriptTypes(source: string): string {
  let out = source;

  // Remove `interface Foo { ... }` and `type Foo = ...;` preserving newlines
  out = out.replace(
    /^\s*(?:export\s+)?interface\s+[A-Za-z_$][\w$]*(?:\s*<[^>]*>)?\s*\{[^}]*\}/gm,
    (m) => m.replace(/[^\n]/g, '')
  );
  out = out.replace(
    /^\s*(?:export\s+)?type\s+[A-Za-z_$][\w$]*(?:\s*<[^>]*>)?\s*=[^;]+;/gm,
    (m) => m.replace(/[^\n]/g, '')
  );

  // Remove `as Type` assertions (e.g., `x as number`, `x as number[]`)
  out = out.replace(/\s+as\s+[A-Za-z_$][\w$<>\[\]\s|&]*(?=[;,)\]\n])/g, '');

  // Remove parameter / variable type annotations `: Type` before `=`, `,`, `)`, `;`, `{`
  // Avoid touching object literals or ternary `? ... : ...` by matching after identifiers/params
  out = out.replace(
    /(\b(?:let|const|var)\s+[A-Za-z_$][\w$]*)\s*:\s*[^=;\n]+?(\s*[=;])/g,
    '$1$2'
  );
  out = out.replace(
    /(\(\s*(?:[A-Za-z_$][\w$]*\s*:\s*[^,)=]+(?:\s*,\s*[A-Za-z_$][\w$]*\s*:\s*[^,)=]+)*)\s*\))/g,
    (params) => params.replace(/([A-Za-z_$][\w$]*)\s*:\s*[^,)=]+/g, '$1')
  );
  // Function return types: `): number {` or `): void =>`
  out = out.replace(/\)\s*:\s*[A-Za-z_$][\w$<>\[\]\s|&]*?(\s*(?:\{|=>))/g, ')$1');

  return out;
}

/**
 * Collect declared variable names in the script so we can snapshot them safely.
 */
export function extractDeclaredVars(code: string): string[] {
  const vars = new Set<string>();
  const declRegex = /\b(?:let|const|var)\s+([A-Za-z_$][\w$]*)/g;
  let m: RegExpExecArray | null;
  while ((m = declRegex.exec(code)) !== null) {
    if (!RESERVED_IDENTIFIERS.has(m[1])) {
      vars.add(m[1]);
    }
  }
  return Array.from(vars);
}

/**
 * Build a safe snapshot expression that evaluates each variable inside try/catch
 * so block-scoped variables outside their block are simply skipped.
 */
function buildSnapshotFn(vars: string[]): string {
  if (vars.length === 0) return '() => ({})';
  const entries = vars.map(
    (v) => `try{if(typeof ${v}!=='undefined'&&typeof ${v}!=='function')__s[${JSON.stringify(v)}]=${v};}catch{}`
  );
  return `()=>{const __s={};${entries.join('')}return __s;}`;
}

interface LoopSpan {
  headerLine: number;
  closeBraceIndex: number;
  lastBodyLine: number;
  loopVar: string | null;
}

/**
 * Find top-level `for (...) { ... }` and `while (...) { ... }` blocks using a
 * character scanner that respects strings, template literals, and comments.
 */
function findTopLevelLoops(code: string): LoopSpan[] {
  const spans: LoopSpan[] = [];
  const len = code.length;
  let i = 0;
  let line = 1;
  let braceDepth = 0;

  const skipString = (quote: string) => {
    i++;
    while (i < len) {
      const ch = code[i];
      if (ch === '\\') {
        if (code[i + 1] === '\n') line++;
        i += 2;
        continue;
      }
      if (ch === '\n') line++;
      if (ch === quote) {
        i++;
        break;
      }
      i++;
    }
  };

  const skipLineComment = () => {
    while (i < len && code[i] !== '\n') i++;
  };

  const skipBlockComment = () => {
    i += 2;
    while (i < len) {
      if (code[i] === '\n') line++;
      if (code[i] === '*' && code[i + 1] === '/') {
        i += 2;
        break;
      }
      i++;
    }
  };

  while (i < len) {
    const ch = code[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      skipString(ch);
      continue;
    }
    if (ch === '/' && code[i + 1] === '/') {
      skipLineComment();
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      skipBlockComment();
      continue;
    }
    if (ch === '{') {
      braceDepth++;
      i++;
      continue;
    }
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      i++;
      continue;
    }

    // Check for top-level `for` or `while` keyword
    if (braceDepth === 0 && (code.startsWith('for', i) || code.startsWith('while', i))) {
      const kw = code.startsWith('for', i) ? 'for' : 'while';
      const prevChar = i > 0 ? code[i - 1] : ' ';
      const nextChar = code[i + kw.length] ?? ' ';
      if (!/[A-Za-z0-9_$]/.test(prevChar) && /[\s(]/.test(nextChar)) {
        const headerLine = line;
        let j = i + kw.length;
        while (j < len && /\s/.test(code[j])) {
          if (code[j] === '\n') line++;
          j++;
        }
        if (code[j] === '(') {
          // Scan matching ')'
          let parenDepth = 1;
          const headerStart = j + 1;
          j++;
          while (j < len && parenDepth > 0) {
            if (code[j] === '\n') line++;
            else if (code[j] === '(') parenDepth++;
            else if (code[j] === ')') parenDepth--;
            j++;
          }
          const headerText = code.slice(headerStart, j - 1);
          const loopVarMatch = headerText.match(/\b(?:let|var)\s+([A-Za-z_$][\w$]*)\b/);
          const loopVar =
            loopVarMatch && ['step', 'i', 'iter', 'epoch'].includes(loopVarMatch[1])
              ? loopVarMatch[1]
              : null;

          while (j < len && /\s/.test(code[j])) {
            if (code[j] === '\n') line++;
            j++;
          }
          if (code[j] === '{') {
            let innerDepth = 1;
            let lastNonEmptyLine = line;
            j++;
            while (j < len && innerDepth > 0) {
              const c = code[j];
              if (c === '\n') {
                line++;
                j++;
                continue;
              }
              if (c === '"' || c === "'" || c === '`') {
                const q = c;
                j++;
                while (j < len) {
                  if (code[j] === '\\') {
                    if (code[j + 1] === '\n') line++;
                    j += 2;
                    continue;
                  }
                  if (code[j] === '\n') line++;
                  if (code[j] === q) {
                    j++;
                    break;
                  }
                  j++;
                }
                lastNonEmptyLine = line;
                continue;
              }
              if (c === '/' && code[j + 1] === '/') {
                while (j < len && code[j] !== '\n') j++;
                continue;
              }
              if (c === '/' && code[j + 1] === '*') {
                j += 2;
                while (j < len && !(code[j] === '*' && code[j + 1] === '/')) {
                  if (code[j] === '\n') line++;
                  j++;
                }
                j += 2;
                continue;
              }
              if (c === '{') {
                innerDepth++;
                lastNonEmptyLine = line;
              } else if (c === '}') {
                innerDepth--;
                if (innerDepth === 0) {
                  spans.push({
                    headerLine,
                    closeBraceIndex: j,
                    lastBodyLine: Math.max(headerLine, lastNonEmptyLine),
                    loopVar,
                  });
                  i = j + 1;
                  break;
                }
              } else if (!/\s/.test(c)) {
                lastNonEmptyLine = line;
              }
              j++;
            }
            continue;
          }
        }
      }
    }

    i++;
  }

  return spans;
}

export function instrumentJavaScript(rawCode: string, isTypeScript = false): {
  code: string;
  hasExplicitEmit: boolean;
} {
  const jsCode = isTypeScript ? stripTypeScriptTypes(rawCode) : rawCode;
  const hasExplicitEmit = /\bemit\s*\(/.test(jsCode);
  if (hasExplicitEmit) {
    return { code: jsCode, hasExplicitEmit: true };
  }

  const vars = extractDeclaredVars(jsCode);
  const snapshotFn = buildSnapshotFn(vars);
  const loops = findTopLevelLoops(jsCode);

  if (loops.length === 0) {
    const totalLines = jsCode.split('\n').length;
    const suffix = `\nif(__TRACE_FRAMES__.length===0){__capture_frame__(${totalLines},1,(${snapshotFn})());}`;
    return { code: jsCode + suffix, hasExplicitEmit: false };
  }

  // Insert from back to front so indices stay valid
  let result = jsCode;
  for (let idx = loops.length - 1; idx >= 0; idx--) {
    const span = loops[idx];
    const stepExpr = span.loopVar ? `(${span.loopVar}+1)` : 'null';
    const injection = `;__capture_frame__(${span.lastBodyLine},${stepExpr},(${snapshotFn})());`;
    result =
      result.slice(0, span.closeBraceIndex) + injection + result.slice(span.closeBraceIndex);
  }

  const totalLines = jsCode.split('\n').length;
  result += `\nif(__TRACE_FRAMES__.length===0){__capture_frame__(${totalLines},1,(${snapshotFn})());}`;

  return { code: result, hasExplicitEmit: false };
}
