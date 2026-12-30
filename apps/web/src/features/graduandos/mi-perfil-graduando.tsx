import { useState, type FormEvent } from 'react';
import { GraduationCap, Search } from 'lucide-react';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import { CambiarContrasena } from '@/features/personal/cambiar-contrasena';
import { CambiarCorreo } from '@/features/personal/correo-mi-perfil';
import { fechaLarga, horaCorta } from '@/features/institucion/fechas';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Boton, CampoCelular, Fila, Vacio } from '@/features/institucion/piezas';
import { Tarjeta } from '@/features/institucion/portal-comun';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { FALTA_CELULAR, celularCompleto } from '@/shared/utils/numeros-escritos';
import { recibido } from './portal-contrato';
import type { Portal } from './portal-comun';

/** Estos datos los corrige Administración: se piden por Ayuda y la respuesta llega ahí mismo. */
const PedirCorreccion = ({ portal }: { portal: Portal }) => <div className="pie-tarjeta grid gap-3">
  <p className="text-base text-muted-foreground">Estos datos los corrige Master Express.</p>
  <div className="acciones"><Boton variante="outline" onClick={() => portal.ir({ seccion: 'ayuda', nuevo: 'datos' })}>Pedir una corrección</Boton></div>
</div>;

export function CorreoYContrasena({ portal }: { portal: Portal }) {
  const { correo } = portal.inicio.cuenta;
  return <>
    <EncabezadoOperativo nivel={1} titulo="Correo y contraseña" referencia={portal.titulo} descripcion="Lo que usas para entrar a tu cuenta." />
    <div className="grid gap-5 lg:grid-cols-2">
      <Tarjeta titulo="Correo">
        <p className="text-lg font-medium [overflow-wrap:anywhere]">{correo}</p>
        <p className="text-base text-muted-foreground">Para cambiarlo te enviamos un código a este correo y otro al nuevo.</p>
        <div className="acciones"><CambiarCorreo correo={correo} alActualizar={portal.refrescar} /></div>
      </Tarjeta>
      <Tarjeta titulo="Contraseña">
        <p className="text-base text-muted-foreground">Te enviamos un código a tu correo y con él escribes la contraseña nueva.</p>
        <div className="acciones"><CambiarContrasena correo={correo} /></div>
      </Tarjeta>
    </div>
  </>;
}

export function MisDatos({ portal }: { portal: Portal }) {
  const { cuenta } = portal.inicio;
  const documento = tiposDocumentoIdentidad.find(tipo => tipo.registro === cuenta.tipo_documento)?.codigo ?? '';
  return <>
    <EncabezadoOperativo nivel={1} titulo="Mis datos" referencia={portal.titulo} descripcion="Quién eres y cómo hablamos contigo." />
    <div className="grid gap-5 lg:grid-cols-2">
      <Tarjeta titulo="Celular"><Celular key={cuenta.celular} portal={portal} /></Tarjeta>
      <Tarjeta titulo="Identidad">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fila titulo="Nombre">{nombreHumano(cuenta.nombre)}</Fila>
          <Fila titulo="Documento">{[documento, cuenta.numero_documento].filter(Boolean).join(' ')}</Fila>
          {cuenta.acudiente && <Fila titulo="Acudiente">{cuenta.acudiente}</Fila>}
        </dl>
        <PedirCorreccion portal={portal} />
      </Tarjeta>
    </div>
  </>;
}

export function MiGraduacion({ portal }: { portal: Portal }) {
  const { ceremonias, union } = portal.inicio;
  const estados = { por_venir: 'Programada', hoy: 'Es hoy', realizada: 'Realizada', cancelada: 'Cancelada' };
  return <>
    <EncabezadoOperativo nivel={1} titulo="Mi graduación" referencia={portal.titulo} descripcion="Dónde te gradúas, según el listado de tu institución." />
    {ceremonias.length === 0 && <Vacio icono={GraduationCap} titulo={union === 'unida' ? 'Todavía no tienes ceremonia' : union === 'en_revision' ? 'Estamos buscando tu graduación' : 'Tu cuenta no está unida a una graduación'}>
      {union === 'unida' ? 'Cuando tu institución te incluya en una, la verás aquí.' : <Boton icono={Search} onClick={() => portal.ir({ buscar: 1 })}>{union === 'sin_unir' ? 'Buscar mi graduación' : 'Revisar mis datos'}</Boton>}
    </Vacio>}
    <div className="grid gap-5 lg:grid-cols-2">{ceremonias.map(ceremonia => <Tarjeta key={ceremonia.id} titulo={ceremonia.nombre}>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Fila titulo="Institución">{ceremonia.institucion}</Fila>
        <Fila titulo="Grado o programa">{ceremonia.programa}</Fila>
        <Fila titulo="Fecha">{fechaLarga(ceremonia.fecha)}</Fila>
        <Fila titulo="Hora">{horaCorta(ceremonia.hora) || 'Por definir'}</Fila>
        <Fila titulo="Lugar">{ceremonia.lugar ?? 'Por definir'}</Fila>
        <Fila titulo="Estado">{estados[ceremonia.estado]}</Fila>
      </dl>
    </Tarjeta>)}</div>
    {ceremonias.length > 0 && <PedirCorreccion portal={portal} />}
  </>;
}

function Celular({ portal }: { portal: Portal }) {
  const guardado = portal.inicio.cuenta.celular ?? '';
  const [celular, escribir] = useState(guardado);
  const [falta, marcar] = useState('');
  const envio = useEnvio<unknown>();
  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!celularCompleto(celular)) { marcar(FALTA_CELULAR); evento.currentTarget.querySelector('input')?.focus(); return; }
    envio.enviarSinClave(() => enviar('/api/mi-graduacion/celular', { celular }, recibido, ['celular']), () => {
      avisar.exito('Guardamos tu celular.', 'Lo usamos si necesitamos hablar contigo.');
      portal.refrescar();
    });
  }
  return <form noValidate onSubmit={guardar} className="tarjeta flex-1 gap-4">
    <CampoCelular etiqueta="Celular" autoComplete="tel-national" value={celular} error={falta || envio.errores.celular} alCambiar={valor => { escribir(valor); marcar(''); }} />
    <AccionesEnvio envio={envio} accion="Guardar celular" deshabilitado={celular === guardado} />
  </form>;
}
