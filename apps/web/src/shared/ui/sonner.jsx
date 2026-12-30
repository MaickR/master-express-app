import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner"

const icono = Icono => <Icono aria-hidden="true" className="size-5" />

/** Avisos breves. El color y el icono salen del tipo: verde, azul, ámbar o rojo. Se piden con `avisar`. Van abajo a la derecha y encima de la barra inferior, en todos los tamaños. */
const Toaster = props => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme}
      duration={6000}
      closeButton
      position="bottom-right"
      offset={{ bottom: "calc(var(--barra-inferior, 0px) + 1.5rem)", right: 24 }}
      mobileOffset={{ bottom: "calc(var(--barra-inferior, 0px) + .75rem)", left: 16, right: 16 }}
      containerAriaLabel="Avisos"
      className="toaster"
      icons={{ success: icono(CircleCheck), info: icono(Info), warning: icono(TriangleAlert), error: icono(CircleAlert) }}
      toastOptions={{ closeButtonAriaLabel: "Cerrar aviso", classNames: { toast: "aviso-breve" } }}
      {...props} />
  );
}

export { Toaster }
