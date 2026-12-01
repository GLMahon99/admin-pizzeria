/** Rojo de marca de PedidosYa. */
export const ROJO_PEDIDOSYA = '#FA0050';

/**
 * Marca de PedidosYa (texto blanco sobre el rojo de la marca), para identificar la integración.
 * Si conseguís el SVG oficial del kit de prensa de PedidosYa, reemplazalo acá y se actualiza en todos lados.
 */
const LogoPedidosYa = ({ alto = 28, className = '' }) => (
    <span
        role="img"
        aria-label="PedidosYa"
        className={`inline-flex items-center justify-center rounded-lg px-2.5 font-black tracking-tight text-white select-none ${className}`}
        style={{ backgroundColor: ROJO_PEDIDOSYA, height: alto, fontSize: alto * 0.5, lineHeight: 1 }}
    >
        PedidosYa
    </span>
);

export default LogoPedidosYa;
