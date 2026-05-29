import React from "react";

export default function PoliticaDeUsoYPrivacidad() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-8">
      <section className="shadow-luxury rounded-xl p-8 border border-blushLight">
        <h1 className="text-3xl font-bold text-gold mb-6 text-center font-serif">Política de Uso y Privacidad</h1>
        <div className="space-y-8">
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">1. Introducción</h2>
            <p className="text-text">
              Bienvenido a <span className="font-semibold">Carla Ruiz Odontología Integral y Estética</span>. Al utilizar nuestra aplicación, aceptas cumplir con los términos y condiciones establecidos en esta política.
            </p>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">2. Uso de la Aplicación</h2>
            <ul className="list-disc list-inside text-text space-y-1">
              <li>El usuario se compromete a hacer un uso adecuado y lícito de la app.</li>
              <li>No está permitido el uso de la app para fines ilegales o no autorizados.</li>
              <li>Nos reservamos el derecho de suspender cuentas que incumplan estas normas.</li>
            </ul>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold font-serif">3. Privacidad y Protección de Datos</h2>
            <p className="text-text">
              Recopilamos y tratamos datos personales de acuerdo con la normativa vigente y únicamente para fines relacionados con la prestación de nuestros servicios.
            </p>
            <ul className="list-disc list-inside text-text space-y-1 mt-2">
              <li>No compartimos tus datos con terceros sin tu consentimiento, salvo obligación legal.</li>
              <li>Puedes ejercer tus derechos de acceso, rectificación y supresión contactándonos.</li>
            </ul>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold mb-2 font-serif">4. Seguridad</h2>
            <p className="text-text">
              Implementamos medidas técnicas y organizativas para proteger tus datos contra accesos no autorizados, pérdida o alteración.
            </p>
          </div>
          <div className="bg-blushLight/30 rounded-lg p-6 border border-blush/20">
            <h2 className="text-xl font-semibold text-gold mb-2 font-serif">5. Cambios en la Política</h2>
            <p className="text-text">
              Nos reservamos el derecho de modificar esta política en cualquier momento. Los cambios serán efectivos desde su publicación en la app.
            </p>
            <p className="text-xs text-mutedText mt-2">Última actualización: 30 de junio de 2025</p>
          </div>
        </div>
      </section>
    </main>
  );
}
