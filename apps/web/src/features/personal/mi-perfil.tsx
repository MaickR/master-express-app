import { avisar } from '@/shared/utils/avisar';
import type { ComponentType, HTMLAttributes, ButtonHTMLAttributes } from 'react';
import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Home, LockKeyhole, UserRound } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { paneles } from '@/features/acceso/destinos';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Card as CardBase, CardContent as CardContentBase, CardHeader as CardHeaderBase, CardTitle as CardTitleBase } from '@/shared/ui/card';
import { Button as ButtonBase } from '@/shared/ui/button';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { ErrorSesion, type Identidad } from '@/features/acceso/cliente-sesion';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import { CambiarContrasena } from './cambiar-contrasena';
import { CambiarCorreo, CambiarIdentificador } from './correo-mi-perfil';
import { consultarPerfil, cambiarPersonal, errorPersonal, etiquetasRoles } from './cliente-personal';
import { BienvenidaRol, rolesConGuia } from '@/shared/components/bienvenida-rol';
import CamposNombre, { type PartesDelNombre } from './campos-nombre';
const Card = CardBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardHeader = CardHeaderBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardTitle = CardTitleBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const CardContent = CardContentBase as ComponentType<HTMLAttributes<HTMLDivElement>>;
const Button = ButtonBase as ComponentType<ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'outline' }>;
export default function MiPerfil({ identidad }: { identidad: Identidad }) {
  useEffect(() => { document.getElementById('titulo-mi-perfil')?.focus(); }, []);
  const { actualizarIdentidad } = useSesion();
  const cliente = useQueryClient();
  const [nombre, setNombre] = useState<PartesDelNombre>({});
  const datos = useQuery({ queryKey: ['mi-perfil', identidad.id], queryFn: ({ signal }) => consultarPerfil(signal), retry: false });
  const nombreEditado = { nombres: nombre.nombres ?? datos.data?.nombres ?? '', apellidos: nombre.apellidos ?? datos.data?.apellidos ?? '' };
  const nombreModificado = nombreEditado.nombres !== (datos.data?.nombres ?? '') || nombreEditado.apellidos !== (datos.data?.apellidos ?? '');
  const guardar = useMutation({
    mutationFn: () => cambiarPersonal('/api/mi-perfil', nombreEditado, ['perfil.nombres', 'perfil.apellidos']),
    onSuccess: async () => {
      avisar.exito('Tu perfil quedó guardado.', 'Tu nombre se ve así desde ahora.');
      await cliente.invalidateQueries({ queryKey: ['mi-perfil', identidad.id] });
      setNombre({});
      await actualizarIdentidad();
    },
  });
  const [pestana, cambiarPestana] = useState('personal');
  const [guia, abrirGuia] = useState<string | false>(false);
  const [parametros] = useSearchParams();
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const rol = identidad.roles.find(codigo => codigo === parametros.get('panel'))
    ?? (identidad.roles.length === 1 ? identidad.roles[0] : undefined);
  const panel = rol ? paneles[rol] : null;
  const grupos = [{ id: 'inicio', destinos: [{ id: 'panel', label: panel ? 'Volver al panel' : 'Elegir panel', icon: Home }] }];
  function volver() {
    const origen = ubicacion.state?.origenPerfil;
    if (panel && typeof origen?.ruta === 'string' && origen.ruta.split('?')[0] === panel.ruta) {
      if (rol === 'finanzas') navegar(-1);
      else navegar(origen.ruta, { state: origen.estado });
    } else {
      navegar(panel?.ruta ?? '/');
    }
  }
  const roles = (datos.data?.roles ?? identidad.roles).map(codigo => etiquetasRoles.find(([valor]) => valor === codigo)?.[1] ?? codigo);
  const persona = nombreHumano(datos.data?.nombre, datos.data?.correo);
  return (
    <PanelOperativo grupos={grupos} activo="perfil" rol={panel?.nombre ?? 'Mi perfil'} nombre={identidad.nombre} alSeleccionar={volver}
      alAbrirPerfil={() => document.getElementById('titulo-mi-perfil')?.focus()}>
      <div className="panel-pagina max-w-5xl space-y-5 [&_input]:min-h-11 [&_button]:min-h-11 [&_button]:h-auto [&_button]:whitespace-normal">
        <EncabezadoOperativo nivel={1} id="titulo-mi-perfil" titulo="Mi perfil" icono={UserRound}
          descripcion="Actualiza tus datos personales y protege el acceso a tu cuenta." />
        {datos.isPending && <p role="status">Cargando tu perfil…</p>}
        {datos.isError && <div role="alert">{errorPersonal(datos.error)} <Button onClick={() => void datos.refetch()}>Reintentar</Button></div>}
        {datos.data && <>
          <section aria-label="Identidad de la cuenta" className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4 sm:gap-6 sm:p-6">
            {persona ? <AvatarIniciales nombre={persona} nombres={datos.data.nombres} apellidos={datos.data.apellidos} className="size-16 text-xl sm:size-20 sm:text-2xl" />
              : <span aria-hidden="true" className="panel-avatar size-16 sm:size-20"><UserRound className="size-7" /></span>}
            <div className="min-w-[min(100%,12rem)] flex-1 space-y-1">
              <h2 className="break-words font-heading text-xl font-bold">{persona || 'Mi cuenta'}</h2>
              <p className="break-words text-sm text-muted-foreground">{datos.data.correo}</p>
              <div className="flex flex-wrap gap-1.5">{roles.map(nombreRol => <EstadoOperativo key={nombreRol} tono="info">{nombreRol}</EstadoOperativo>)}</div>
              {(rol ? [rol] : identidad.roles).filter(codigo => rolesConGuia.includes(codigo)).map(codigo =>
                <Button id={'guia-' + codigo} key={codigo} variant="outline" onClick={() => abrirGuia(codigo)}>
                  {(rol ? [rol] : identidad.roles).filter(item => rolesConGuia.includes(item)).length === 1 ? 'Guía de mi rol' : 'Guía de ' + (paneles[codigo]?.nombre ?? codigo)}
                </Button>)}
              {guia && <BienvenidaRol codigo={guia} identidad={identidad} voluntaria restaurar={'guia-' + guia} alCerrar={() => abrirGuia(false)} />}
            </div>
          </section>
          <Tabs.Root value={pestana} onValueChange={cambiarPestana}>
            <Tabs.List aria-label="Opciones de Mi perfil" className="pestanas mb-4">
              <Tabs.Trigger className="pestana" value="personal"><UserRound aria-hidden="true" className="size-4 shrink-0" /> Información personal</Tabs.Trigger>
              <Tabs.Trigger className="pestana" value="seguridad"><LockKeyhole aria-hidden="true" className="size-4 shrink-0" /> Seguridad de acceso</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="personal" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card><CardHeader><CardTitle>Información personal</CardTitle></CardHeader><CardContent className="space-y-5">
                {datos.data.puede_editar_nombre && <form className="space-y-4" onSubmit={evento => {
                  evento.preventDefault();
                  if (!guardar.isPending && nombreModificado) guardar.mutate();
                }}>
                    {(!datos.data.nombres || !datos.data.apellidos) && <p className="text-sm text-muted-foreground">Completa tus nombres y apellidos para identificarlos por separado.</p>}
                    <CamposNombre id="perfil" nombre={nombreEditado} editar={(campo, valor) => { guardar.reset(); setNombre({ ...nombre, [campo]: valor }); }}
                      errores={guardar.error instanceof ErrorSesion ? guardar.error.campos : []} deshabilitado={guardar.isPending} />
                    {guardar.isError && !(guardar.error instanceof ErrorSesion && guardar.error.campos.length > 0) &&
                      <p role="alert" className="text-sm text-destructive">{errorPersonal(guardar.error)}</p>}
                    <Button disabled={guardar.isPending || !nombreModificado}>{guardar.isPending ? 'Guardando…' : 'Guardar cambios'}</Button>
                </form>}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <dl className="min-w-0 text-sm [overflow-wrap:anywhere]">
                    <div><dt className="text-muted-foreground">{datos.data.identificador_sin_buzon ? 'Identificador de acceso' : 'Correo de acceso'}</dt><dd className="font-medium">{datos.data.correo}</dd></div>
                    <div className="mt-2"><dt className="text-muted-foreground">Rol</dt><dd className="font-medium">{roles.join(', ')}</dd></div>
                  </dl>
                  {datos.data.identificador_sin_buzon
                    ? <CambiarIdentificador correo={datos.data.correo} alActualizar={async () => {
                      avisar.exito('Identificador actualizado.', 'Esta sesión sigue abierta. La próxima vez entras con el nuevo.');
                      await cliente.invalidateQueries({ queryKey: ['mi-perfil', identidad.id] });
                      await actualizarIdentidad();
                    }} />
                    : <CambiarCorreo correo={datos.data.correo} alActualizar={() => cliente.invalidateQueries({ queryKey: ['mi-perfil', identidad.id] })} />}
                </div>
              </CardContent></Card>
            </Tabs.Content>
            <Tabs.Content value="seguridad" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card><CardHeader><CardTitle>Seguridad de acceso</CardTitle></CardHeader><CardContent className="space-y-5">
                <p className="text-base">{datos.data.identificador_sin_buzon
                  ? 'Esta cuenta no recibe correos. Si olvidas la contraseña, un administrador te da una temporal.'
                  : 'Te enviamos un código a tu correo y con él escribes la contraseña nueva.'}</p>
                <CambiarContrasena correo={datos.data.correo} sinBuzon={datos.data.identificador_sin_buzon} />
              </CardContent></Card>
            </Tabs.Content>
          </Tabs.Root>
        </>}
      </div>
    </PanelOperativo>
  );
}
