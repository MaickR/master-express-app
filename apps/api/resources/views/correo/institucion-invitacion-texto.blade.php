Master Express te invitó

Hola,

@if ($url)
Master Express ya registró a {{ $razonSocial }} y te invitó a manejar sus graduaciones. Los datos están llenos: solo revísalos y crea tu contraseña con este enlace:

{!! $url !!}

El enlace vence {{ $vigencia }} días después de este mensaje y solo puede usarse una vez. Si no esperabas este correo, ignóralo.
@else
Master Express te dio acceso a {{ $razonSocial }}. Entra con la cuenta que ya tienes con este correo.
@endif

Equipo de MasterExpress Control
