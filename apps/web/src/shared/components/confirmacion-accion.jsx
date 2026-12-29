import { useRef } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/shared/ui/alert-dialog';
import { buttonVariants } from '@/shared/ui/button';

export default function ConfirmacionAccion({ abierta, cambiar, titulo, descripcion, detalle = undefined, accion = 'Confirmar', confirmar, amplia = false, peligro = false }) {
  // * amplia: letra y botones mayores, para las pantallas de Taller. Al abrir, el foco queda en «Cancelar».
  const boton = 'max-w-full' + (amplia ? ' min-h-12 text-base' : '');
  // * peligro: lo que quita, rechaza o cancela se confirma en rojo.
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
        <AlertDialogTitle className={amplia ? 'text-xl' : undefined}>{titulo}</AlertDialogTitle>
        <AlertDialogDescription className={amplia ? 'text-base text-foreground' : undefined}>{descripcion}</AlertDialogDescription>
      </AlertDialogHeader>
      {detalle}
      <AlertDialogFooter>
        <AlertDialogCancel className={boton}>Cancelar</AlertDialogCancel>
        <AlertDialogAction className={peligro ? buttonVariants({ variant: 'destructive', className: boton }) : boton} onClick={confirmar}>{accion}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
