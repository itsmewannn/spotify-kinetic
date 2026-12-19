Option Explicit

Dim fso, shell, scriptDir, pythonwPath, appPath, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
pythonwPath = fso.BuildPath(scriptDir, ".venv\Scripts\pythonw.exe")
appPath = fso.BuildPath(scriptDir, "desktop_app.py")

If Not fso.FileExists(pythonwPath) Then
    MsgBox "Virtual environment not found. Please run start.bat once to install dependencies.", 16, "Kinetic Lyric Visualizer"
    WScript.Quit 1
End If

shell.CurrentDirectory = scriptDir
cmd = """" & pythonwPath & """ """ & appPath & """"
' Window style 0 = completely hidden (no black terminal), False = non-blocking
shell.Run cmd, 0, False
