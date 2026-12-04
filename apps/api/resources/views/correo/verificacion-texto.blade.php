Verifica tu correo

Hola,

{{ $cambioDeCorreo ?? 'Solicitaste verificar tu correo para continuar con el registro en MasterExpress Control.' }}
Tu código de verificación es {{ $codigo }}.
Vence {{ $vigencia }} minutos después de solicitarlo.

{{ isset($cambioDeCorreo) ? 'Usa este código solo en Mi perfil. Si el cambio te resulta desconocido, ignora este mensaje.' : 'Si tú no solicitaste el registro, puedes ignorar este mensaje.' }}

Equipo de MasterExpress Control
