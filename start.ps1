# Start JobSyncAI (Express API + static site on http://localhost:3001)
$node = "C:\Program Files\nodejs\node.exe"
if (Test-Path $node) {
  & $node server.js
} else {
  node server.js
}
