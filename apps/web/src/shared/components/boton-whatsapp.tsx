import { MessageCircle } from 'lucide-react';
import { buttonVariants } from '@/shared/ui/button';
import { cn } from '@/shared/lib/utils';
import { enlaceWhatsApp, tieneWhatsApp } from '@/shared/utils/whatsapp';

/** Escribirle a un graduando desde el WhatsApp de quien atiende. Sin celular lo dice, en vez de abrir un número que no existe. */
export function BotonWhatsApp({ celular, texto, nombre, etiqueta = 'WhatsApp', variante = 'outline', className }: {
  celular?: string | null; texto: string; nombre?: string | null; etiqueta?: string; variante?: 'outline' | 'default'; className?: string;
}) {
  if (!tieneWhatsApp(celular)) return <p className="self-center text-sm text-muted-foreground">Sin celular registrado para escribirle.</p>;
  return <a href={enlaceWhatsApp(celular, texto)} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: variante }), 'min-h-11', className)}
    aria-label={nombre ? `${etiqueta} a ${nombre}` : undefined}><MessageCircle aria-hidden="true" />{etiqueta}</a>;
}
