Verifica tu correo

Hola,

{{ $cambioDeCorreo ?? 'Solicitaste verificar tu correo para continuar con el registro en MasterExpress Control.' }}
Tu código de verificación es {{ $codigo }}.
Vence {{ $vigencia }} minutos después de solicitarlo.

{{ isset($cambioDeCorreo) ? 'No lo compartas con nadie. Si no pediste este cambio, ignora este mensaje: tu cuenta sigue igual.' : 'Si tú no solicitaste el registro, puedes ignorar este mensaje.' }}

Equipo de MasterExpress Control
