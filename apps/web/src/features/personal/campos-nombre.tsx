import type { ComponentType, InputHTMLAttributes, LabelHTMLAttributes } from 'react';
import { Input as InputBase } from '@/shared/ui/input';
import { Label as LabelBase } from '@/shared/ui/label';

const Input = InputBase as ComponentType<InputHTMLAttributes<HTMLInputElement>>;
const Label = LabelBase as ComponentType<LabelHTMLAttributes<HTMLLabelElement>>;
const campos = [
  ['nombres', 'Nombres', 'given-name'],
  ['apellidos', 'Apellidos', 'family-name'],
] as const;

export type PartesDelNombre = { nombres?: string | null; apellidos?: string | null };

export default function CamposNombre({ id, nombre, editar, errores, deshabilitado }: {
  id: string;
  nombre?: PartesDelNombre;
  editar?: (campo: 'nombres' | 'apellidos', valor: string) => void;
  errores: readonly string[];
  deshabilitado?: boolean;
}) {
  return <div className="grid gap-4 sm:grid-cols-2">
    {campos.map(([campo, etiqueta, autocompletar]) => {
      const control = id + '-' + campo;
      const error = errores.some(clave => clave.endsWith('.' + campo));
      return <div className="min-w-0 space-y-2" key={campo}>
        <Label htmlFor={control}>{etiqueta}</Label>
        <Input id={control} placeholder={campo === 'nombres' ? 'Ejemplo: María Fernanda' : 'Ejemplo: Gómez Ruiz'} name={campo} required maxLength={127} disabled={deshabilitado}
          autoComplete={autocompletar}
          {...(editar ? { value: nombre?.[campo] ?? '', onChange: evento => editar(campo, evento.target.value) }
            : { defaultValue: nombre?.[campo] ?? '' })}
          aria-invalid={error} aria-describedby={error ? control + '-error' : undefined} />
        {error && <p id={control + '-error'} className="text-sm text-destructive" role="alert">
          Revisa este campo. Puedes usar letras, espacios, guiones y apóstrofos.
        </p>}
      </div>;
    })}
  </div>;
}
