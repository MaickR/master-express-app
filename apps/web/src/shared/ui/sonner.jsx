"use client";
import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner"

const Toaster = ({
  ...props
}) => {
  const { theme = "system" } = useTheme()

  return (
    (<Sonner
      theme={theme}
      duration={4000}
      closeButton
      position="bottom-right"
      containerAriaLabel="Avisos"
      className="toaster group"
      toastOptions={{
        closeButtonAriaLabel: "Cerrar aviso",
        classNames: {
          closeButton: "after:absolute after:inset-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2",
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props} />)
  );
}

export { Toaster }
