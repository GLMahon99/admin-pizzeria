import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FlaskConical } from 'lucide-react';
import api from '../api/axiosConfig';
import LogoPedidosYa from './LogoPedidosYa';
import useIsMobile from '../hooks/useIsMobile';

const esVerdadero = (v) => [true, 1, '1', 'true'].includes(v);

/**
 * Cartel en Pedidos cuando el local envía con PedidosYa en modo prueba:
 * los clientes pagan de verdad, pero no sale ningún repartidor.
 */
const AvisoModoPruebaPedidosYa = () => {
    const [visible, setVisible] = useState(false);
    const isMobile = useIsMobile();

    useEffect(() => {
        let cancelado = false;
        api.get('/admin/config-details')
            .then(({ data }) => {
                if (cancelado) return;
                const delivery = data.acepta_delivery == null ? true : esVerdadero(data.acepta_delivery);
                setVisible(!!data.pedidosya_disponible && delivery
                    && data.envio_proveedor === 'pedidosya' && esVerdadero(data.pya_modo_test));
            })
            .catch(() => { /* Sin la configuración no mostramos el cartel */ });
        return () => { cancelado = true; };
    }, []);

    if (!visible) return null;

    return (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 md:p-5">
            <div className="flex items-start gap-3 flex-1">
                <span className="shrink-0 w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                    <FlaskConical size={20} aria-hidden="true" />
                </span>
                <div className="space-y-1">
                    <p className="flex flex-wrap items-center gap-2 font-black text-amber-900 text-sm">
                        <LogoPedidosYa alto={14} /> está en modo prueba
                    </p>
                    <p className="text-xs font-bold text-amber-800 leading-relaxed">
                        Los envíos se crean de prueba: <b>no va a salir ningún repartidor</b>. Tus clientes pagan igual, así que desactivalo antes de recibir pedidos reales.
                    </p>
                </div>
            </div>
            {!isMobile && (
                <Link
                    to="/configuracion?seccion=envio"
                    className="shrink-0 inline-flex items-center justify-center px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black uppercase tracking-widest transition-all active:scale-95"
                >
                    Desactivar modo prueba
                </Link>
            )}
        </div>
    );
};

export default AvisoModoPruebaPedidosYa;
