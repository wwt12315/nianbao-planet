# 年报星球 · 图片 OCR
# 用 Windows 自带的 OCR 引擎（Windows.Media.Ocr）读取图片文字。
# 不联网、不依赖第三方服务。
#
# 用法: powershell -File ocr.ps1 <图片路径> <输出文本路径>
# 成功: 退出码 0，输出文件为 UTF-8 文本
# 失败: 退出码 1，输出文件为 "OCR_FAILED: 原因"
#
# 注意：脚本内不要写中文。PowerShell 5.1 读取无 BOM 的 UTF-8 文件时按 ANSI 解释，中文字面量会乱码。
# 所有面向用户的文案都放在 Node 侧（lib/ocr.js）。

param(
  [Parameter(Mandatory = $true)][string]$ImagePath,
  [Parameter(Mandatory = $true)][string]$OutPath
)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Save-Result([string]$text, [int]$code) {
  [System.IO.File]::WriteAllText($OutPath, $text, $utf8)
  exit $code
}

try {
  if (-not (Test-Path -LiteralPath $ImagePath)) { Save-Result 'OCR_FAILED: image not found' 1 }

  Add-Type -AssemblyName System.Runtime.WindowsRuntime | Out-Null
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.DataWriter, Windows.Storage.Streams, ContentType = WindowsRuntime]

  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and
      $_.GetParameters().Count -eq 1 -and
      $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]

  function Await($task, $type) {
    $asTask = $asTaskGeneric.MakeGenericMethod($type)
    $netTask = $asTask.Invoke($null, @($task))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
  }

  $bytes = [System.IO.File]::ReadAllBytes($ImagePath)
  if ($bytes.Length -eq 0) { Save-Result 'OCR_FAILED: empty image' 1 }

  $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $writer = New-Object Windows.Storage.Streams.DataWriter($stream)
  $writer.WriteBytes($bytes)
  $null = Await ($writer.StoreAsync()) ([UInt32])
  $null = $writer.DetachStream()
  $stream.Seek(0)

  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])

  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if ($null -eq $engine) {
    $lang = New-Object Windows.Globalization.Language('zh-Hans-CN')
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
  }
  if ($null -eq $engine) { Save-Result 'OCR_FAILED: no OCR language pack installed' 1 }

  $maxDim = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
  $width = $decoder.PixelWidth
  $height = $decoder.PixelHeight
  $parts = New-Object System.Collections.Generic.List[string]

  if ($width -le $maxDim -and $height -le $maxDim) {
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $parts.Add($result.Text)
  }
  else {
    # 长图切片识别，切片之间留 200px 重叠，避免文字被切断
    $sliceHeight = 6000
    $step = $sliceHeight - 200
    for ($y = 0; $y -lt $height; $y += $step) {
      $chunkHeight = [Math]::Min($sliceHeight, $height - $y)
      $bounds = New-Object Windows.Graphics.Imaging.BitmapBounds
      $bounds.X = 0
      $bounds.Y = $y
      $bounds.Width = $width
      $bounds.Height = $chunkHeight

      $transform = New-Object Windows.Graphics.Imaging.BitmapTransform
      $transform.Bounds = $bounds
      if ($width -gt $maxDim) {
        $transform.ScaledWidth = [uint32]$maxDim
        $transform.ScaledHeight = [uint32][Math]::Floor($chunkHeight * $maxDim / $width)
      }

      $bitmap = Await ($decoder.GetSoftwareBitmapAsync(
          [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,
          [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied,
          $transform,
          [Windows.Graphics.Imaging.ExifOrientationMode]::IgnoreExifOrientation,
          [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage
        )) ([Windows.Graphics.Imaging.SoftwareBitmap])
      $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
      $parts.Add($result.Text)
      if ($chunkHeight -lt $sliceHeight) { break }
    }
  }

  Save-Result ($parts -join "`n") 0
}
catch {
  Save-Result ("OCR_FAILED: " + $_.Exception.Message) 1
}
