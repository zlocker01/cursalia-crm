import React from "react";

export const dynamic = "force-static";

export default function Privacidad() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-8">
      <section className="shadow-luxury rounded-xl p-8 border border-blushLight">
        <h1 className="text-3xl font-bold text-gold mb-2 text-center font-serif">
          Aviso de Privacidad
        </h1>
        <p className="text-center text-xs text-mutedText mb-6">
          Última actualización: 27 de diciembre de 2026
        </p>
        <div className="space-y-6">
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              1. Identidad y domicilio del responsable
            </h2>
            <p className="text-text">
              <span className="font-semibold">Cursalia Experiencias Gastronómicas</span>{" "}
              (en adelante, «Cursalia»), con domicilio en Av. Monterrey 284,
              Colonia Roma Sur, Ciudad de México, y correo electrónico de contacto
              para temas de privacidad beristaindelamora@gmail.com, es responsable del tratamiento
              de los datos personales que nos proporcionas, de conformidad con lo
              dispuesto por la Ley Federal de Protección de Datos Personales en
              Posesión de los Particulares (LFPDPPP), su Reglamento y los
              Lineamientos del Aviso de Privacidad.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              2. Datos personales que recabamos
            </h2>
            <p className="text-text">
              Para prestar nuestros servicios recabamos, de manera directa y a
              través de medios electrónicos, las siguientes categorías de datos:
            </p>
            <ul className="list-disc list-inside text-text space-y-1 mt-2">
              <li>
                <span className="font-semibold">Datos de identificación:</span>{" "}
                nombre completo y fecha de nacimiento.
              </li>
              <li>
                <span className="font-semibold">Datos de contacto:</span> correo
                electrónico y número telefónico.
              </li>
              <li>
                <span className="font-semibold">Datos de reserva y servicio:</span>{" "}
                clases o servicios seleccionados, fechas y horarios, historial de
                clases, promociones y notas.
              </li>
              <li>
                <span className="font-semibold">Datos de comunicación:</span>{" "}
                mensajes que nos envíes a través del asistente de WhatsApp o de
                los formularios de contacto.
              </li>
              <li>
                <span className="font-semibold">Datos de navegación:</span>{" "}
                cookies, dirección IP y tipo de navegador, conforme a nuestra
                Política de Cookies.
              </li>
            </ul>
            <p className="text-text mt-2">
              No recabamos datos personales sensibles conforme a la LFPDPPP. Los
              datos de pago (tarjeta bancaria) se procesan de forma directa y
              segura por nuestro proveedor de pagos; Cursalia no almacena en sus
              sistemas los números de tarjeta ni códigos de seguridad.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              3. Finalidades primarias del tratamiento
            </h2>
            <p className="text-text">
              Los datos personales son necesarios para las siguientes finalidades
              primarias, sin las cuales no podríamos prestarte el servicio:
            </p>
            <ul className="list-disc list-inside text-text space-y-1 mt-2">
              <li>Registrar y administrar tu cuenta de alumno.</li>
              <li>Gestionar la agenda, reserva y confirmación de clases.</li>
              <li>Procesar pagos y emitir los comprobantes correspondientes.</li>
              <li>Brindarte atención, soporte y seguimiento.</li>
              <li>Enviarte comunicaciones transaccionales (confirmaciones, recordatorios y cambios en tus reservas).</li>
              <li>Cumplir con las obligaciones legales aplicables.</li>
            </ul>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              4. Finalidades secundarias
            </h2>
            <p className="text-text">
              De manera adicional, y solo con tu consentimiento, podremos usar tus
              datos para las siguientes finalidades secundarias. Si no deseas
              recibir estas comunicaciones, puedes oponerte en cualquier momento
              mediante los medios indicados en la sección 8:
            </p>
            <ul className="list-disc list-inside text-text space-y-1 mt-2">
              <li>Enviarte promociones, descuentos y novedades de Cursalia.</li>
              <li>Remitirte nuestro boletín informativo (newsletter).</li>
              <li>Realizar encuestas de satisfacción y mejora del servicio.</li>
            </ul>
            <p className="text-text mt-2">
              La negativa al tratamiento de estas finalidades secundarias no será
              motivo para negarte los servicios que solicitas.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              5. Transferencias de datos personales
            </h2>
            <p className="text-text">
              Para cumplir con las finalidades descritas, Cursalia puede transferir
              tus datos personales a los siguientes terceros, siempre bajo
              contratos de confidencialidad y únicamente para los fines
              señalados:
            </p>
            <ul className="list-disc list-inside text-text space-y-1 mt-2">
              <li>
                <span className="font-semibold">Proveedores de pago (Stripe):</span>{" "}
                para procesar cobros de manera segura.
              </li>
              <li>
                <span className="font-semibold">Proveedores de infraestructura y
                almacenamiento (Supabase, Vercel):</span> para alojar la aplicación y
                sus datos.
              </li>
              <li>
                <span className="font-semibold">Plataformas de mensajería
                (WhatsApp/Meta):</span> cuando te comunicas con nosotros a través de
                WhatsApp.
              </li>
              <li>
                <span className="font-semibold">Proveedores de correo (Resend):</span>{" "}
                para el envío de notificaciones y confirmaciones.
              </li>
            </ul>
            <p className="text-text mt-2">
              En ningún caso venderemos, rentaremos o compartiremos tus datos
              personales con fines de mercadotecnia de terceros sin tu
              consentimiento previo.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              6. Derechos ARCO y revocación del consentimiento
            </h2>
            <p className="text-text">
              Tienes derecho a conocer qué datos personales tenemos de ti, para
              qué los utilizamos y las condiciones del uso que les damos
              (Acceso); solicitar su corrección cuando sean inexactos o estén
              incompletos (Rectificación); solicitar que se eliminen cuando
              consideres que no se requieren para las finalidades previstas
              (Cancelación); y oponerte a su uso para fines específicos
              (Oposición). También puedes revocar en cualquier momento el
              consentimiento que nos hayas otorgado.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              7. Medios para ejercer tus derechos y limitar el uso de tus datos
            </h2>
            <p className="text-text">
              Para ejercer tus derechos ARCO, revocar tu consentimiento o limitar
              el uso y divulgación de tus datos, envía una solicitud al correo
              electrónico beristaindelamora@gmail.com, indicando tu nombre, la
              descripción clara de tu solicitud y un medio de contacto para
              notificarte la respuesta. Atenderemos tu solicitud en un plazo
              máximo de 20 días hábiles contados a partir de su recepción.
            </p>
            <p className="text-text mt-2">
              Si prefieres no recibir comunicaciones promocionales, puedes darte
              de baja directamente desde el enlace «Cancelar suscripción»
              incluido en nuestros correos.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              8. Seguridad de los datos
            </h2>
            <p className="text-text">
              Implementamos medidas de seguridad técnicas, administrativas y
              físicas para proteger tus datos personales contra daño, pérdida,
              alteración, destrucción o uso, acceso o tratamiento no autorizado.
              Sin embargo, ninguna transmisión por internet o sistema de
              almacenamiento es 100 % segura, por lo que no podemos garantizar una
              seguridad absoluta.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              9. Cambios al Aviso de Privacidad
            </h2>
            <p className="text-text">
              Nos reservamos el derecho de modificar o actualizar este Aviso de
              Privacidad en cualquier momento. Los cambios serán publicados en
              esta página e indicaremos la fecha de última actualización. Te
              recomendamos revisarlo periódicamente.
            </p>
          </div>

          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">
              10. Autoridad de protección de datos
            </h2>
            <p className="text-text">
              Si consideras que tu derecho a la protección de datos personales ha
              sido vulnerado, podrás acudir ante el Instituto Nacional de
              Transparencia, Acceso a la Información y Protección de Datos
              Personales (INAI), a través de su sitio web{" "}
              <a
                href="https://www.inai.org.mx"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gold underline"
              >
                www.inai.org.mx
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
