# Writes each line of a text file to a 16 kHz mono 16-bit WAV using Windows text-to-speech.
param([string]$LinesFile, [string]$OutDir)
Add-Type -AssemblyName System.Speech
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.Rate = 0
$i = 0
foreach ($line in Get-Content -Encoding UTF8 $LinesFile) {
  $s.SetOutputToWaveFile((Join-Path $OutDir ("{0:D3}.wav" -f $i)), $fmt)
  $s.Speak($line)
  $i++
}
$s.SetOutputToNull()
$s.Dispose()
Write-Output "wrote $i files"
