Tu solicitud institucional fue aprobada

Hola,

Aprobamos la solicitud de {{ $razonSocial }} ({{ $tipo }}, sede {{ $sede }}).
@if ($url)
Para ingresar, define tu contraseña con este enlace de un solo uso:

{!! $url !!}

El enlace vence {{ $vigencia }} días después de este mensaje y solo puede usarse una vez.
@else
Ya puedes ingresar con la cuenta de este correo. Solo verás la información de tu institución.
@endif

Equipo de MasterExpress Control
