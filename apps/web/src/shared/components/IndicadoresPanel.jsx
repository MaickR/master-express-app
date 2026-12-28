import React, { useId } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/shared/lib/utils";

/**
 * @param {{
 *   indicadores: { label: string, value: React.ReactNode, icon: import("lucide-react").LucideIcon,
 *     tono?: "principal" | "exito" | "aviso" | "neutro", destino?: string }[],
 *   className?: string, estadoNavegacion?: object
 * }} props
 */
export default function IndicadoresPanel({ indicadores, className, estadoNavegacion }) {
  const id = useId();
  return (
    <dl className={cn("panel-indicadores", className)}>
      {indicadores.map(({ label, value, icon: Icono, tono = "principal", destino }, indice) => (
        <div key={label} className={cn("panel-indicador", destino && "panel-indicador--accion relative focus-within:ring-2 focus-within:ring-ring")}>
          <dt>
            <span className="panel-indicador__icono" data-tono={tono}>
              <Icono aria-hidden="true" className="size-[18px]" />
            </span>
            {destino ? <Link to={destino} state={estadoNavegacion} aria-describedby={`${id}-${indice}`}
              className="panel-texto-accion mt-3 block after:absolute after:inset-0 focus-visible:outline-none">{label}</Link>
              : <span className="mt-3 block">{label}</span>}
          </dt>
          <dd id={`${id}-${indice}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
