import React from "react";

export default function PoliticaDeCookies() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-8">
      <section className="shadow-luxury rounded-xl p-8 border border-blushLight">
        <h1 className="text-3xl font-bold text-gold mb-6 text-center font-serif">Política de Cookies</h1>
        <div className="space-y-8">
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <p className="text-text">
              En <span className="font-semibold">Carla Ruiz Odontología Integral y Estética</span> utilizamos cookies para mejorar la experiencia del usuario, analizar el tráfico y personalizar el contenido. Al continuar navegando por nuestro sitio, aceptas el uso de cookies según lo establecido en esta política.
            </p>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold mb-2 font-serif">¿Qué son las cookies?</h2>
            <p className="text-text">
              Las cookies son pequeños archivos de texto que los sitios web almacenan en tu dispositivo para recordar información sobre tu visita, como tus preferencias y actividad.
            </p>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold mb-2 font-serif">¿Qué tipo de cookies utilizamos?</h2>
            <ul className="list-disc list-inside text-text space-y-1">
              <li><span className="font-semibold">Cookies esenciales:</span> necesarias para el funcionamiento básico de la app.</li>
              <li><span className="font-semibold">Cookies de análisis:</span> nos ayudan a entender cómo interactúas con la app y mejorar nuestros servicios.</li>
              <li><span className="font-semibold">Cookies de preferencias:</span> recuerdan tus configuraciones y preferencias.</li>
            </ul>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold mb-2 font-serif">¿Cómo puedes gestionar las cookies?</h2>
            <p className="text-text">
              Puedes configurar tu navegador para rechazar o eliminar cookies. Sin embargo, algunas funcionalidades de la app pueden verse afectadas.
            </p>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold mb-2 font-serif">Actualizaciones</h2>
            <p className="text-text">
              Nos reservamos el derecho de modificar esta política en cualquier momento. Te recomendamos revisarla periódicamente.
            </p>
            <p className="text-xs text-mutedText mt-2">Última actualización: 30 de junio de 2025</p>
          </div>
        </div>
      </section>
    </main>
  );
}
