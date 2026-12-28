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
import MiGraduacion from '@/features/graduandos/mi-graduacion';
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
  const vinculo = useQuery({ queryKey: ['portal-graduando', identidad.id, 'vinculo'], enabled: verificado, refetchOnWindowFocus: true,
    queryFn: ({ signal }) => listarGraduandos(1, {}, signal) });
  const vinculados = vinculo.isError ? [] : vinculo.data?.data ?? [];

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
              {inicio && <p>{vinculados.length ? 'Aquí ves tus ceremonias y tus datos.' : 'Aquí ves el estado de tu cuenta.'}</p>}
            </div>
          </div>
        </header>
        {inicio ? vinculados.length ? (
          vinculados.map(perfil => <MiGraduacion key={perfil.id} actorId={identidad.id} perfil={perfil} />)
        ) : (
          <Tarjeta className="shadow-none">
            <Encabezado className="flex-row flex-wrap items-start gap-3 space-y-0 p-4 sm:p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-suave text-primary-suave-foreground">
                <GraduationCap aria-hidden="true" className="size-5" />
              </span>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <Titulo><h2 className="text-lg leading-snug">Estado de tu cuenta</h2></Titulo>
              </div>
              {verificado && <CorreoVerificado />}
            </Encabezado>
            <Contenido className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5">
              {!verificado ? <p role="status">Tu cuenta está creada.</p>
                : vinculo.isError ? (
                  <div role="alert" className="space-y-3">
                    <p>No pudimos consultar el estado de tu cuenta. Revisa la conexión.</p>
                    <BotonPerfil type="button" variant="outline" className="min-h-11 h-auto whitespace-normal shadow-none"
                      onClick={() => void vinculo.refetch()}>Volver a intentar</BotonPerfil>
                  </div>
                ) : vinculo.isPending ? <p role="status">Consultando el estado de tu cuenta…</p>
                  : (
                    <div role="status" className="space-y-2 leading-relaxed">
                      <p className="font-medium">Tu cuenta está lista, pero todavía no está unida a tu graduación.</p>
                      <p><strong>Qué sigue:</strong> Master Express busca tu nombre y tu documento en el listado que envía tu colegio o universidad, y une tu cuenta. Si todavía no han enviado el listado, puede tardar unos días. Aquí mismo verás tu ceremonia cuando esté lista.</p>
                      <p>Si te gradúas pronto y sigue igual, pregunta en tu institución si ya enviaron el listado con tu nombre.</p>
                    </div>
                  )}
              <Separator />
              <BotonPerfil type="button" variant="outline"
                className="min-h-11 h-auto whitespace-normal shadow-none motion-reduce:transition-none"
                onClick={() => elegirSeccion('perfil')}>
                Ver mi perfil <ArrowRight aria-hidden="true" />
              </BotonPerfil>
            </Contenido>
          </Tarjeta>
        ) : (
          <DatosCuentaPortal nombre={identidad.nombre} correo={identidad.correo} verificado={verificado || null} />
        )}
      </div>
    </PanelOperativo>
  );
}
