Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
readyMarker = appDir & "\data\.runtime_ready"
shell.CurrentDirectory = appDir
If fso.FileExists(readyMarker) Then
  shell.Run """" & appDir & "\run.bat" & """", 0, False
Else
  shell.Run """" & appDir & "\run.bat" & """", 1, False
End If
