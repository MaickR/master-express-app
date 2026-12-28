@extends('correo.base', ['titulo' => $asunto])

@section('contenido')
<p style="margin:0 0 12px;">Hola,</p>
<p style="margin:0 0 16px;">Hay una respuesta para la solicitud <strong>{{ $numero }}</strong> de {{ $institucion }}.</p>
@if ($texto)
<p style="margin:0 0 16px;padding:12px;border:1px solid #D9D4C7;">{!! nl2br(e($texto)) !!}</p>
@endif
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
    <tr>
        <td bgcolor="#16181D" style="background-color:#16181D;">
            <a href="{{ $url }}" style="display:inline-block;border:1px solid #16181D;padding:12px 18px;color:#FBFAF7;font-size:16px;line-height:22px;font-weight:bold;text-decoration:underline;">Entrar a mi portal</a>
        </td>
    </tr>
</table>
<p style="margin:0;">Allí ves la solicitud completa, en «Solicitudes».</p>
@endsection
