use serde::Serialize;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, State};

const NATIVE_TIMEOUT_SECS: u64 = 15;

#[derive(Default)]
struct NativeRunState {
    active_cancel: Mutex<Option<Arc<AtomicBool>>>,
    active_child: Mutex<Option<Arc<Mutex<Option<Child>>>>>,
}

#[derive(Serialize, Clone)]
struct RuntimeInfo {
    id: String,
    available: bool,
    kind: String,
    command: Option<String>,
    version: Option<String>,
}

#[derive(Serialize, Clone)]
struct NativeStdoutPayload {
    run_id: u64,
    line: String,
    is_stderr: bool,
}

#[derive(Serialize, Clone)]
struct NativeDonePayload {
    run_id: u64,
    duration_ms: u128,
    error: Option<String>,
}

fn configure_command(cmd: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    {
        let _ = cmd;
    }
}

fn probe_command(program: &str, version_arg: &str) -> Option<String> {
    let mut cmd = Command::new(program);
    cmd.arg(version_arg)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    configure_command(&mut cmd);
    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    let first_line = stdout
        .lines()
        .chain(stderr.lines())
        .find(|l| !l.trim().is_empty())
        .unwrap_or("available")
        .trim()
        .chars()
        .take(64)
        .collect::<String>();
    Some(first_line)
}

fn find_first_available(candidates: &[(&str, &str)]) -> Option<(String, String)> {
    for (prog, arg) in candidates {
        if let Some(ver) = probe_command(prog, arg) {
            return Some(((*prog).to_string(), ver));
        }
    }
    None
}

/// Detect installed local compilers/interpreters for universal native execution.
#[tauri::command]
fn detect_available_runtimes() -> Vec<RuntimeInfo> {
    let specs: &[(&str, &[(&str, &str)])] = &[
        ("cpp", &[("g++", "--version"), ("clang++", "--version")]),
        ("c", &[("gcc", "--version"), ("clang", "--version")]),
        ("rust", &[("rustc", "--version")]),
        ("go", &[("go", "version")]),
        ("java", &[("javac", "-version")]),
        ("ruby", &[("ruby", "--version")]),
        ("php", &[("php", "--version")]),
        (
            "shell",
            if cfg!(windows) {
                &[("pwsh", "--version"), ("powershell", "-Command $PSVersionTable.PSVersion.ToString()")]
            } else {
                &[("bash", "--version"), ("sh", "--version")]
            },
        ),
    ];

    specs
        .iter()
        .map(|(id, candidates)| {
            if let Some((cmd, ver)) = find_first_available(candidates) {
                RuntimeInfo {
                    id: (*id).to_string(),
                    available: true,
                    kind: "native".to_string(),
                    command: Some(cmd),
                    version: Some(ver),
                }
            } else {
                RuntimeInfo {
                    id: (*id).to_string(),
                    available: false,
                    kind: "native".to_string(),
                    command: None,
                    version: None,
                }
            }
        })
        .collect()
}

/// Stop any active native execution.
#[tauri::command]
fn stop_native_run(state: State<NativeRunState>) -> Result<(), String> {
    if let Ok(mut guard) = state.active_cancel.lock() {
        if let Some(flag) = guard.take() {
            flag.store(true, Ordering::SeqCst);
        }
    }
    if let Ok(mut guard) = state.active_child.lock() {
        if let Some(child_arc) = guard.take() {
            if let Ok(mut child_opt) = child_arc.lock() {
                if let Some(ref mut child) = *child_opt {
                    let _ = child.kill();
                }
            }
        }
    }
    Ok(())
}

fn compile_and_build_run_cmd(
    language: &str,
    work_dir: &PathBuf,
    code: &str,
) -> Result<(String, Vec<String>), String> {
    let exe_ext = if cfg!(windows) { ".exe" } else { "" };

    match language {
        "cpp" => {
            let src = work_dir.join("main.cpp");
            let bin = work_dir.join(format!("main{exe_ext}"));
            fs::write(&src, code).map_err(|e| format!("Failed to write main.cpp: {e}"))?;
            let (compiler, _) = find_first_available(&[("g++", "--version"), ("clang++", "--version")])
                .ok_or_else(|| "C++ compiler (g++ or clang++) not found in PATH".to_string())?;
            let mut cmd = Command::new(&compiler);
            cmd.arg("-O2")
                .arg("-std=c++17")
                .arg(&src)
                .arg("-o")
                .arg(&bin);
            configure_command(&mut cmd);
            let out = cmd.output().map_err(|e| format!("Failed to invoke {compiler}: {e}"))?;
            if !out.status.success() {
                let err_msg = String::from_utf8_lossy(&out.stderr).trim().to_string();
                return Err(if err_msg.is_empty() {
                    "C++ compilation failed".to_string()
                } else {
                    err_msg
                });
            }
            Ok((bin.to_string_lossy().to_string(), vec![]))
        }
        "c" => {
            let src = work_dir.join("main.c");
            let bin = work_dir.join(format!("main{exe_ext}"));
            fs::write(&src, code).map_err(|e| format!("Failed to write main.c: {e}"))?;
            let (compiler, _) = find_first_available(&[("gcc", "--version"), ("clang", "--version")])
                .ok_or_else(|| "C compiler (gcc or clang) not found in PATH".to_string())?;
            let mut cmd = Command::new(&compiler);
            cmd.arg("-O2")
                .arg(&src)
                .arg("-lm")
                .arg("-o")
                .arg(&bin);
            configure_command(&mut cmd);
            let out = cmd.output().map_err(|e| format!("Failed to invoke {compiler}: {e}"))?;
            if !out.status.success() {
                let err_msg = String::from_utf8_lossy(&out.stderr).trim().to_string();
                return Err(if err_msg.is_empty() {
                    "C compilation failed".to_string()
                } else {
                    err_msg
                });
            }
            Ok((bin.to_string_lossy().to_string(), vec![]))
        }
        "rust" => {
            let src = work_dir.join("main.rs");
            let bin = work_dir.join(format!("main{exe_ext}"));
            fs::write(&src, code).map_err(|e| format!("Failed to write main.rs: {e}"))?;
            let mut cmd = Command::new("rustc");
            cmd.arg("-O").arg(&src).arg("-o").arg(&bin);
            configure_command(&mut cmd);
            let out = cmd
                .output()
                .map_err(|e| format!("Failed to invoke rustc (not found in PATH?): {e}"))?;
            if !out.status.success() {
                let err_msg = String::from_utf8_lossy(&out.stderr).trim().to_string();
                return Err(if err_msg.is_empty() {
                    "Rust compilation failed".to_string()
                } else {
                    err_msg
                });
            }
            Ok((bin.to_string_lossy().to_string(), vec![]))
        }
        "go" => {
            let src = work_dir.join("main.go");
            fs::write(&src, code).map_err(|e| format!("Failed to write main.go: {e}"))?;
            Ok(("go".to_string(), vec!["run".to_string(), src.to_string_lossy().to_string()]))
        }
        "java" => {
            let src = work_dir.join("Main.java");
            fs::write(&src, code).map_err(|e| format!("Failed to write Main.java: {e}"))?;
            let mut cmd = Command::new("javac");
            cmd.arg(&src);
            configure_command(&mut cmd);
            let out = cmd
                .output()
                .map_err(|e| format!("Failed to invoke javac (JDK not found in PATH?): {e}"))?;
            if !out.status.success() {
                let err_msg = String::from_utf8_lossy(&out.stderr).trim().to_string();
                return Err(if err_msg.is_empty() {
                    "Java compilation failed".to_string()
                } else {
                    err_msg
                });
            }
            Ok((
                "java".to_string(),
                vec![
                    "-cp".to_string(),
                    work_dir.to_string_lossy().to_string(),
                    "Main".to_string(),
                ],
            ))
        }
        "ruby" => {
            let src = work_dir.join("solution.rb");
            fs::write(&src, code).map_err(|e| format!("Failed to write solution.rb: {e}"))?;
            Ok(("ruby".to_string(), vec![src.to_string_lossy().to_string()]))
        }
        "php" => {
            let src = work_dir.join("solution.php");
            fs::write(&src, code).map_err(|e| format!("Failed to write solution.php: {e}"))?;
            Ok(("php".to_string(), vec![src.to_string_lossy().to_string()]))
        }
        "shell" => {
            if cfg!(windows) {
                let src = work_dir.join("script.ps1");
                fs::write(&src, code).map_err(|e| format!("Failed to write script.ps1: {e}"))?;
                let shell = if probe_command("pwsh", "--version").is_some() {
                    "pwsh"
                } else {
                    "powershell"
                };
                Ok((
                    shell.to_string(),
                    vec![
                        "-NoProfile".to_string(),
                        "-ExecutionPolicy".to_string(),
                        "Bypass".to_string(),
                        "-File".to_string(),
                        src.to_string_lossy().to_string(),
                    ],
                ))
            } else {
                let src = work_dir.join("script.sh");
                fs::write(&src, code).map_err(|e| format!("Failed to write script.sh: {e}"))?;
                let shell = if probe_command("bash", "--version").is_some() {
                    "bash"
                } else {
                    "sh"
                };
                Ok((shell.to_string(), vec![src.to_string_lossy().to_string()]))
            }
        }
        other => Err(format!("Unsupported native language: {other}")),
    }
}

/// Run code in a local native runtime and stream stdout/stderr lines in real time.
#[tauri::command]
fn run_native_code(
    app: AppHandle,
    state: State<NativeRunState>,
    run_id: u64,
    language: String,
    code: String,
) -> Result<(), String> {
    let _ = stop_native_run(state.clone());

    let cancel_flag = Arc::new(AtomicBool::new(false));
    if let Ok(mut guard) = state.active_cancel.lock() {
        *guard = Some(cancel_flag.clone());
    }

    let child_holder: Arc<Mutex<Option<Child>>> = Arc::new(Mutex::new(None));
    if let Ok(mut guard) = state.active_child.lock() {
        *guard = Some(child_holder.clone());
    }

    thread::spawn(move || {
        let start = Instant::now();
        let work_dir = std::env::temp_dir().join(format!("mlv_run_{run_id}"));
        let _ = fs::create_dir_all(&work_dir);

        let result: Result<(), String> = (|| {
            let (program, args) = compile_and_build_run_cmd(&language, &work_dir, &code)?;

            let mut cmd = Command::new(&program);
            cmd.args(&args)
                .current_dir(&work_dir)
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
            configure_command(&mut cmd);

            let mut child = cmd
                .spawn()
                .map_err(|e| format!("Failed to start {program}: {e}"))?;

            let stdout = child.stdout.take();
            let stderr = child.stderr.take();

            if let Ok(mut guard) = child_holder.lock() {
                *guard = Some(child);
            }

            let app_out = app.clone();
            let out_handle = stdout.map(|s| {
                thread::spawn(move || {
                    let reader = BufReader::new(s);
                    for line in reader.lines().map_while(Result::ok) {
                        let _ = app_out.emit(
                            "native-run-stdout",
                            NativeStdoutPayload {
                                run_id,
                                line,
                                is_stderr: false,
                            },
                        );
                    }
                })
            });

            let app_err = app.clone();
            let err_handle = stderr.map(|s| {
                thread::spawn(move || {
                    let reader = BufReader::new(s);
                    for line in reader.lines().map_while(Result::ok) {
                        let _ = app_err.emit(
                            "native-run-stdout",
                            NativeStdoutPayload {
                                run_id,
                                line,
                                is_stderr: true,
                            },
                        );
                    }
                })
            });

            // Poll child process with timeout & cancel support
            let mut timed_out = false;
            let mut cancelled = false;
            let mut exit_ok = true;
            let mut exit_code: Option<i32> = None;

            loop {
                if cancel_flag.load(Ordering::SeqCst) {
                    cancelled = true;
                    if let Ok(mut guard) = child_holder.lock() {
                        if let Some(ref mut c) = *guard {
                            let _ = c.kill();
                        }
                    }
                    break;
                }
                if start.elapsed() > Duration::from_secs(NATIVE_TIMEOUT_SECS) {
                    timed_out = true;
                    if let Ok(mut guard) = child_holder.lock() {
                        if let Some(ref mut c) = *guard {
                            let _ = c.kill();
                        }
                    }
                    break;
                }

                let status_opt = {
                    let mut guard = child_holder.lock().map_err(|_| "Lock error".to_string())?;
                    match *guard {
                        Some(ref mut c) => c.try_wait().map_err(|e| format!("Wait error: {e}"))?,
                        None => break,
                    }
                };

                if let Some(status) = status_opt {
                    exit_ok = status.success();
                    exit_code = status.code();
                    break;
                }

                thread::sleep(Duration::from_millis(20));
            }

            if let Some(h) = out_handle {
                let _ = h.join();
            }
            if let Some(h) = err_handle {
                let _ = h.join();
            }

            if cancelled {
                return Err("Execution stopped by user".to_string());
            }
            if timed_out {
                return Err(format!(
                    "Native execution timed out after {NATIVE_TIMEOUT_SECS}s — Process terminated"
                ));
            }
            if !exit_ok {
                return Err(format!(
                    "Process exited with code {}",
                    exit_code.map(|c| c.to_string()).unwrap_or_else(|| "unknown".to_string())
                ));
            }
            Ok(())
        })();

        let _ = fs::remove_dir_all(&work_dir);

        let _ = app.emit(
            "native-run-done",
            NativeDonePayload {
                run_id,
                duration_ms: start.elapsed().as_millis(),
                error: result.err(),
            },
        );
    });

    Ok(())
}

/// Export trace JSON directly into the user's Downloads directory.
#[tauri::command]
fn export_trace_to_downloads(filename: String, content: String) -> Result<String, String> {
    let downloads_dir: PathBuf = dirs::download_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Unable to resolve Downloads directory".to_string())?;

    let safe_name = filename
        .replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
    let target_path = downloads_dir.join(safe_name);

    fs::write(&target_path, content).map_err(|e| format!("Failed to write trace file: {e}"))?;
    Ok(target_path.to_string_lossy().to_string())
}

fn build_app_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let export_item = MenuItem::with_id(
        app,
        "export-trace",
        "Export trace.json",
        true,
        Some("CmdOrCtrl+E"),
    )?;
    let reset_item = MenuItem::with_id(
        app,
        "reset-progress",
        "Reset Progress",
        true,
        None::<&str>,
    )?;
    let cmd_palette_item = MenuItem::with_id(
        app,
        "command-palette",
        "Command Palette",
        true,
        Some("CmdOrCtrl+K"),
    )?;

    let file_menu = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &export_item,
            &reset_item,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some("Quit"))?,
        ],
    )?;

    let view_menu = Submenu::with_items(
        app,
        "View",
        true,
        &[&cmd_palette_item],
    )?;

    Menu::with_items(app, &[&file_menu, &view_menu])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(NativeRunState::default())
        .plugin(tauri_plugin_store::Builder::new().build())
        .setup(|app| {
            let menu = build_app_menu(app.handle())?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let id = event.id().as_ref();
                match id {
                    "export-trace" => {
                        let _ = app_handle.emit("menu-action", "export-trace");
                    }
                    "reset-progress" => {
                        let _ = app_handle.emit("menu-action", "reset-progress");
                    }
                    "command-palette" => {
                        let _ = app_handle.emit("menu-action", "command-palette");
                    }
                    _ => {}
                }
            });

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            export_trace_to_downloads,
            detect_available_runtimes,
            run_native_code,
            stop_native_run
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
