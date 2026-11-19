# Script mở kết nối Public HTTPS (Cloudflare Tunnel) cho HIS Phòng Khám
# Yêu cầu: Frontend Next.js đang chạy ở cổng 3000 (và Backend NestJS đang chạy ở cổng 4000)

$exe = "C:\Users\Admin\.his-clinic\cloudflared\cloudflared.exe"
if (!(Test-Path $exe)) {
    Write-Host "Dang tai cloudflared.exe..." -ForegroundColor Yellow
    New-Item -ItemType Directory -Force -Path (Split-Path $exe) | Out-Null
    curl.exe -L -o $exe "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
}

Write-Host "Dang khoi tao duong dan Public HTTPS cho HIS Phong Kham (http://127.0.0.1:3000)..." -ForegroundColor Cyan
Write-Host "Giu cua so nay mo trong suot thoi gian chia se ra ngoai Internet." -ForegroundColor Gray
& $exe tunnel --url http://127.0.0.1:3000 --protocol http2 --no-autoupdate
