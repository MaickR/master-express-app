@extends('correo.base', ['titulo' => 'Master Express te invitó'])

@section('contenido')
<p style="margin:0 0 12px;">Hola,</p>
@if ($url)
<p style="margin:0 0 16px;">Master Express ya registró a <strong>{{ $razonSocial }}</strong> y te invitó a manejar sus graduaciones. Los datos están llenos: solo revísalos y crea tu contraseña.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
    <tr>
        <td bgcolor="#16181D" style="background-color:#16181D;">
            <a href="{{ $url }}" style="display:inline-block;border:1px solid #16181D;padding:12px 18px;color:#FBFAF7;font-size:16px;line-height:22px;font-weight:bold;text-decoration:underline;">Aceptar la invitación</a>
        </td>
    </tr>
</table>
<p style="margin:0 0 12px;">Si el botón no funciona, usa el <a href="{{ $url }}" style="color:#8C602A;text-decoration:underline;">enlace directo</a>.</p>
<p style="margin:0;">El enlace vence {{ $vigencia }} días después de este mensaje y solo puede usarse una vez. Si no esperabas este correo, ignóralo.</p>
@else
<p style="margin:0;">Master Express te dio acceso a <strong>{{ $razonSocial }}</strong>. Entra con la cuenta que ya tienes con este correo.</p>
@endif
@endsection
