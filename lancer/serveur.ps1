# Petit serveur local pour Dessin RGIE : aucune installation requise (PowerShell est fourni avec Windows).
$ErrorActionPreference = 'Stop'
$racine = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'application'))
$port = 5173
$adresse = "http://localhost:$port/"

if (-not (Test-Path (Join-Path $racine 'index.html'))) {
  Write-Host "Le dossier 'application' est introuvable à côté de ce fichier." -ForegroundColor Red
  Write-Host "Décompressez entièrement le ZIP avant de lancer (ne lancez pas depuis l'intérieur du ZIP)."
  Read-Host "Appuyez sur Entrée pour fermer"
  exit 1
}

$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json'; '.webmanifest' = 'application/manifest+json'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.ttf' = 'font/ttf'; '.ico' = 'image/x-icon'
}

$ecouteur = New-Object System.Net.HttpListener
$ecouteur.Prefixes.Add($adresse)
try {
  $ecouteur.Start()
} catch {
  # Port déjà pris : le programme tourne probablement déjà, on ouvre simplement le navigateur.
  Write-Host "Dessin RGIE semble déjà lancé : ouverture du navigateur..."
  Start-Process $adresse
  exit 0
}

Write-Host ""
Write-Host "  Dessin RGIE est lancé : $adresse" -ForegroundColor Green
Write-Host "  Le navigateur va s'ouvrir. Laissez cette fenêtre ouverte tant que vous travaillez."
Write-Host "  Pour arrêter : fermez cette fenêtre. Vos dessins restent enregistrés dans le navigateur."
Write-Host ""
Start-Process $adresse

try {
  while ($ecouteur.IsListening) {
    $tache = $ecouteur.GetContextAsync()
    while (-not $tache.AsyncWaitHandle.WaitOne(500)) { }
    $ctx = $tache.GetAwaiter().GetResult()
    try {
      $chemin = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
      if ($chemin -eq '/') { $chemin = '/index.html' }
      $fichier = [System.IO.Path]::GetFullPath((Join-Path $racine $chemin.TrimStart('/').Replace('/', '\')))
      if ($fichier.StartsWith($racine) -and (Test-Path $fichier -PathType Leaf)) {
        $octets = [System.IO.File]::ReadAllBytes($fichier)
        $ext = [System.IO.Path]::GetExtension($fichier).ToLower()
        $ctx.Response.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
        $ctx.Response.ContentLength64 = $octets.Length
        $ctx.Response.OutputStream.Write($octets, 0, $octets.Length)
      } else {
        $ctx.Response.StatusCode = 404
      }
    } catch {
      $ctx.Response.StatusCode = 500
    } finally {
      $ctx.Response.Close()
    }
  }
} finally {
  $ecouteur.Stop()
}
