import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type HTMLAttributes } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CircleUserRound, GraduationCap, House } from 'lucide-react';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { contenidoConAyuda } from '@/shared/components/composicion-operativa';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Separator } from '@/shared/ui/separator';
import type { Identidad } from './cliente-sesion';
import GestionGraduandos from '@/features/graduandos/gestion-graduandos';
import { listarGraduandos } from '@/features/graduandos/cliente-graduandos';
import DatosCuentaPortal, { CorreoVerificado } from './datos-cuenta-portal';

type PropsBloque = ComponentType<HTMLAttributes<HTMLDivElement>>;
const Tarjeta = Card as PropsBloque;
const Encabezado = CardHeader as PropsBloque;
const Titulo = CardTitle as PropsBloque;
const Contenido = CardContent as PropsBloque;
const BotonPerfil = Button as ComponentType<ButtonHTMLAttributes<HTMLButtonElement> & { variant: 'outline' }>;

const grupos = [{
  id: 'portal',
  destinos: [
    { id: 'inicio', label: 'Inicio', icon: House },
    { id: 'perfil', label: 'Mi perfil', icon: CircleUserRound },
  ],
}];

export default function PortalGraduando({ identidad }: { identidad: Identidad }) {
  const [seccion, elegirSeccion] = useState('inicio');
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, [seccion]);

  const inicio = seccion === 'inicio';
  const nombre = identidad.nombre.trim();
  // * Laravel incluye graduando en la sesión de una cuenta activa con correo verificado.
  const verificado = identidad.roles.includes('graduando');
  // * El rol no dice que haya vínculo: para una cuenta graduando la API solo devuelve sus registros vinculados.
  const vinculo = useQuery({ queryKey: ['portal-graduando', identidad.id, 'vinculo'], enabled: verificado,
    queryFn: ({ signal }) => listarGraduandos(1, {}, signal) });

  return (
    <PanelOperativo grupos={grupos} activo={seccion} rol="Graduando" codigoRol="graduando" nombre={identidad.nombre}
      alSeleccionar={elegirSeccion} alAbrirPerfil={() => elegirSeccion('perfil')}>
      <div className="panel-pagina max-w-4xl space-y-6">
        <header className={inicio ? 'panel-portada' : 'portal-encabezado'}>
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 [overflow-wrap:anywhere]">
            <div className="min-w-[min(100%,10rem)] flex-1">
              <h1 ref={titulo} tabIndex={-1}>
                {contenidoConAyuda(
                  inicio ? (nombre ? `Hola, ${nombre}` : 'Portal de Graduandos') : 'Mi perfil',
                  inicio ? <AyudaModulo id="portal-graduando" /> : undefined,
                )}
              </h1>
              {inicio && <p>Consulta el estado de tu cuenta y tus datos de perfil.</p>}
            </div>
          </div>
        </header>
        {inicio ? (
          <section aria-labelledby="titulo-ceremonias" className="space-y-4">
            <GestionGraduandos actorId={identidad.id} lectura />
            <Tarjeta className="shadow-none">
              <Encabezado className="flex-row items-start gap-3 space-y-0 p-4 sm:p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-suave text-primary-suave-foreground">
                  <GraduationCap aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
                  <Titulo><h2 id="titulo-ceremonias" className="text-lg leading-snug">Vinculación de tu cuenta</h2></Titulo>
                  {verificado && <CorreoVerificado />}
                </div>
              </Encabezado>
              <Contenido className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5">
                <p role="status" className="text-sm leading-relaxed text-muted-foreground">
                  {!verificado ? 'Tu cuenta está creada.'
                    : vinculo.isError ? 'No pudimos consultar si tu cuenta está vinculada a un registro de graduando.'
                      : !vinculo.data ? 'Consultando la vinculación de tu cuenta…'
                        : vinculo.data.total > 0 ? 'Tu cuenta está vinculada a tu registro de graduando. Sus inscripciones aparecen en el detalle.'
                          : 'Tu cuenta todavía no está vinculada a un registro de graduando. MasterExpress confirma la vinculación.'}
                </p>
                <Separator />
                <BotonPerfil type="button" variant="outline"
                  className="min-h-11 h-auto whitespace-normal shadow-none motion-reduce:transition-none"
                  onClick={() => elegirSeccion('perfil')}>
                  Ver mi perfil <ArrowRight aria-hidden="true" />
                </BotonPerfil>
              </Contenido>
            </Tarjeta>
          </section>
        ) : (
          <DatosCuentaPortal nombre={identidad.nombre} correo={identidad.correo} verificado={verificado || null} />
        )}
      </div>
    </PanelOperativo>
  );
}
