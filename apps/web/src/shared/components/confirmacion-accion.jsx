import { useRef } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/shared/ui/alert-dialog';

export default function ConfirmacionAccion({ abierta, cambiar, titulo, descripcion, accion = 'Confirmar', confirmar }) {
  const activador = useRef(null);
  return <AlertDialog open={abierta} onOpenChange={cambiar}>
    <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-auto rounded-lg"
      onOpenAutoFocus={() => { activador.current = document.activeElement; }}
      onCloseAutoFocus={evento => {
        if (activador.current instanceof HTMLElement && activador.current.isConnected) {
          evento.preventDefault();
          activador.current.focus();
        }
      }}>
      <AlertDialogHeader>
        <AlertDialogTitle>{titulo}</AlertDialogTitle>
        <AlertDialogDescription>{descripcion}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel className="min-h-11">Cancelar</AlertDialogCancel>
        <AlertDialogAction className="min-h-11" onClick={confirmar}>{accion}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
