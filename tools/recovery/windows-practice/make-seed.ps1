$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
public static class IsoFile {
  public static void Save(object image, string output) {
    var stream = (IStream)image;
    var position = Marshal.AllocHGlobal(sizeof(int));
    try {
      using (var destination = new FileStream(output, FileMode.CreateNew)) {
        var buffer = new byte[65536];
        while (true) {
          stream.Read(buffer, buffer.Length, position);
          int size = Marshal.ReadInt32(position);
          if (size == 0) break;
          destination.Write(buffer, 0, size);
        }
      }
    } finally {
      Marshal.FreeHGlobal(position);
    }
  }
}
'@
$seed = New-Object -ComObject IMAPI2FS.MsftFileSystemImage
$seed.VolumeName = 'CIDATA'
$seed.FileSystemsToCreate = 3
$seed.Root.AddTree((Join-Path $PSScriptRoot 'seed'), $false)
$image = $seed.CreateResultImage()
[IsoFile]::Save($image.ImageStream, (Join-Path $PSScriptRoot 'seed.iso'))
