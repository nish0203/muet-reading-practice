$python = "C:\Users\User\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
$url = "http://localhost:8000"

Start-Process -FilePath $python -ArgumentList "-m", "http.server", "8000" -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
Start-Sleep -Milliseconds 700
Start-Process $url
