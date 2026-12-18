#!/bin/zsh
set -eu
cd -- "${0:A:h}"
echo "iPhone Duo · iOS · acceso con la cuenta propietaria"
if [[ "${1:-}" == pantalla ]]; then
  exec /usr/bin/python3 -I -B duo.py pantalla --conservar
fi
echo "  1   Pantalla del Duo por USB (incluye las notificaciones)"
echo "  2   Omarchy en UTM SE con teclado y ratón"
echo "  3   Restaurar la configuración anterior de Omarchy"
read "op?Opción [1] " || exit 1
case "$op" in
  1|"") modo=pantalla ;;
  2) modo=utm ;;
  3) modo=restaurar ;;
  *) exit 1 ;;
esac
if [[ "$modo" != pantalla ]]; then
  echo "Apaga Omarchy y cierra UTM SE antes de cambiar la configuración de la máquina."
  read "ok?Pulsa Intro cuando UTM SE esté cerrada o escribe n para salir. " || exit 1
  [[ -z "$ok" ]] || exit 0
fi
exec /usr/bin/python3 -I -B duo.py "$modo" --conservar
