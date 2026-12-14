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
      <AlertDialogFooter className={detalle ? 'flex-col gap-2 sm:flex-row sm:space-x-0' : undefined}>
        <AlertDialogCancel className={'h-auto min-h-11 max-w-full whitespace-normal' + (detalle ? ' mt-0' : '')}>Cancelar</AlertDialogCancel>
        <AlertDialogAction className="h-auto min-h-11 max-w-full whitespace-normal" onClick={confirmar}>{accion}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
