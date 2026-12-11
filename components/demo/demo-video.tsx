/**
 * El video de la entrega: el flujo completo con un cobro real, que la página
 * no puede ejecutar (el push CoDi cobra a un teléfono real). Sin autoplay:
 * pesa 24 MB y lo inicia quien lo quiera ver.
 */
export function DemoVideo() {
  return (
    <section aria-labelledby="video" className="flex flex-col gap-6">
      <div className="flex max-w-[680px] flex-col gap-2">
        <h2 id="video" className="text-display-l">
          Míralo con un cobro real.
        </h2>
        <p className="text-body-l text-ink-muted">
          El negocio anota la cita por WhatsApp, responde «SÍ» y la clienta
          aprueba el cobro CoDi en su app bancaria. Relay le avisa primero al
          negocio y después a la clienta.
        </p>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
        <video
          src="/relay-demo-video.mp4"
          width={832}
          height={464}
          controls
          playsInline
          preload="metadata"
          className="block h-auto w-full"
        >
          Tu navegador no puede reproducir este video.
        </video>
      </div>
    </section>
  );
}
