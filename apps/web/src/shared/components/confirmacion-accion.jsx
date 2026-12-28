import { useRef } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/shared/ui/alert-dialog';

export default function ConfirmacionAccion({ abierta, cambiar, titulo, descripcion, detalle = undefined, accion = 'Confirmar', confirmar }) {
  const activador = useRef(null);
  return <AlertDialog open={abierta} onOpenChange={cambiar}>
    <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-auto rounded-lg [overflow-wrap:anywhere]"
      onOpenAutoFocus={() => { activador.current = document.activeElement; }}
      onCloseAutoFocus={evento => {
        if (activador.current instanceof HTMLElement && activador.current.isConnected) {
          evento.preventDefault();
          activador.current.focus();
        }
      }}>
      <AlertDialogHeader className={detalle ? 'text-left' : undefined}>
        <AlertDialogTitle>{titulo}</AlertDialogTitle>
        <AlertDialogDescription>{descripcion}</AlertDialogDescription>
      </AlertDialogHeader>
      {detalle}
      <AlertDialogFooter>
        <AlertDialogCancel className="max-w-full">Cancelar</AlertDialogCancel>
        <AlertDialogAction className="max-w-full" onClick={confirmar}>{accion}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
