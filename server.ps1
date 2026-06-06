$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:8000/")
try {
    $l.Start()
    Write-Host "🚀 Localhost running at http://localhost:8000/"
    while ($l.IsListening) {
        $c = $l.GetContext()
        $req = $c.Request
        $res = $c.Response
        $p = $req.Url.LocalPath
        if ($p -eq "/") { $p = "/index.html" }
        $f = Join-Path . $p
        if (Test-Path $f -PathType Leaf) {
            $b = [System.IO.File]::ReadAllBytes($f)
            $res.ContentLength64 = $b.Length
            $res.OutputStream.Write($b, 0, $b.Length)
        } else {
            $res.StatusCode = 404
        }
        $res.Close()
    }
} catch {
    Write-Error $_.Exception.Message
} finally {
    $l.Close()
}
