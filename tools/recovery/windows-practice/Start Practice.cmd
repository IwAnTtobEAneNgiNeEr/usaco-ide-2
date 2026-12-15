@echo off
setlocal
cd /d "%~dp0"
if not exist practice.qcow2 (
  echo Practice disk is missing.
  exit /b 1
)
echo Open http://127.0.0.1:5050 once the app starts.
echo To shut down the VM safely, type system_powerdown at the QEMU prompt.
qemu\qemu-system-x86_64.exe -accel whpx -accel tcg -m 2048 -smp 2 -display none -monitor stdio -serial file:daily.log -drive file=practice.qcow2,format=qcow2,if=virtio -nic user,model=virtio-net-pci,restrict=on,hostfwd=tcp:127.0.0.1:5050-:5050 -no-reboot
exit /b %errorlevel%
