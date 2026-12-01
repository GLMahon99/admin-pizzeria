import { useState, useMemo, useEffect } from 'react';
import { Printer, Tag, Package, Clock, DollarSign, Calendar, Plus, X, Search, Trash2, ShoppingCart, User, Hash, CheckCircle2 } from 'lucide-react';
import api from '../api/axiosConfig';
import { useAuth } from '../context/AuthContext';
import { parseAddress } from '../utils/formatters';
import ArmarItemModal from '../components/ArmarItemModal';
import PagosPorVerificar from '../components/PagosPorVerificar';
import EnvioPedidosYa from '../components/EnvioPedidosYa';
import AvisoModoPruebaPedidosYa from '../components/AvisoModoPruebaPedidosYa';
import useIsMobile from '../hooks/useIsMobile';
import { toast, confirmar } from '../utils/feedback';

const ETIQUETA_SELECCION = { GUSTO: 'Gustos', TOPPING: 'Toppings', ADEREZO: 'Aderezos', GUARNICION: 'Guarnición' };

// Ítem del pedido -> ["Gustos: Chocolate, Frutilla", "Carne extra: +2", "Obs: sin tomate"]
const lineasDetalle = (item) => {
    const lineas = [];
    const porTipo = {};
    for (const sel of item.selecciones || []) {
        (porTipo[sel.tipo] = porTipo[sel.tipo] || []).push(sel.nombre);
    }
    for (const tipo of Object.keys(ETIQUETA_SELECCION)) {
        if (porTipo[tipo]) lineas.push(`${ETIQUETA_SELECCION[tipo]}: ${porTipo[tipo].join(', ')}`);
    }
    if (item.carnes_extra > 0) lineas.push(`Carne extra: +${item.carnes_extra}`);
    if (item.observacion) lineas.push(`Obs: ${item.observacion}`);
    return lineas;
};

const Orders = () => {
    const { user } = useAuth();
    // Estados para la lista y filtros
    const [filter, setFilter] = useState('Hoy');
    const [pedidos, setPedidos] = useState([]);
    const [loading, setLoading] = useState(true);

    // Estados para el Modal de Nuevo Pedido
    const [showNewOrderModal, setShowNewOrderModal] = useState(false);
    // En celular no se cargan pedidos nuevos (solo se ven y gestionan los que entran)
    const isMobile = useIsMobile();
    const [availableProducts, setAvailableProducts] = useState([]);
    const [newOrder, setNewOrder] = useState({
        cliente: '',
        items: []
    });
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('Todas');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const categories = ['Todas', ...new Set(availableProducts.map(p => p.categoria).filter(Boolean))];
    // Producto que se está armando (tamaño, gustos, guarnición...) antes de sumarlo al pedido
    const [armando, setArmando] = useState(null);

    const fetchData = async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            const response = await api.get('/pedidos');
            setPedidos(response.data);
        } catch (error) {
            console.error('Error al cargar pedidos:', error);
            if (!silent) toast.error('No se pudieron cargar los pedidos.');
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        // Carga inicial
        fetchData();

        // Polling silencioso cada 12 segundos
        const interval = setInterval(() => {
            fetchData(true);
        }, 12000);

        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (showNewOrderModal) {
            fetchProducts();
        }
    }, [showNewOrderModal]);

    const fetchProducts = async () => {
        try {
            const res = await api.get('/productos');
            setAvailableProducts(res.data);
        } catch (error) {
            console.error("Error al cargar productos:", error);
        }
    };

    // Pizza con tamaño chico, helado y hamburguesa se arman en una ventana; el resto se suma directo
    const requiereArmado = (prod) =>
        (prod.tipo === 'PIZZA' && prod.pizza?.precio_chica != null) || prod.tipo === 'HELADO' || prod.tipo === 'HAMBURGUESA';

    const agregarItem = (item) => {
        setNewOrder(prev => {
            const existe = prev.items.find(i => i.key === item.key);
            return {
                ...prev,
                items: existe
                    ? prev.items.map(i => (i.key === item.key ? { ...i, cantidad: i.cantidad + item.cantidad } : i))
                    : [...prev.items, item]
            };
        });
    };

    const addItemToOrder = (prod) => {
        if (requiereArmado(prod)) {
            setArmando(prod);
            return;
        }
        agregarItem({
            key: String(prod.id_producto),
            id_producto: prod.id_producto,
            nombre: prod.nombre,
            precio: Number(prod.precio),
            cantidad: 1,
            detalleTexto: []
        });
    };

    const removeItemFromOrder = (key) => {
        setNewOrder(prev => ({ ...prev, items: prev.items.filter(item => item.key !== key) }));
    };

    const calculateTotal = () => {
        return newOrder.items.reduce((acc, item) => acc + (parseFloat(item.precio) * item.cantidad), 0);
    };

    const handleConfirmOrder = async () => {
        if (isSubmitting) return;
        setIsSubmitting(true);

        try {
            const orderData = {
                id_cliente: null, // Para ventas manuales por ahora
                total: calculateTotal(),
                estado: 'Entregado', // Asumimos entregado si es en local
                items: newOrder.items.map(item => ({
                    id_producto: item.id_producto,
                    cantidad: item.cantidad,
                    precio: item.precio,
                    variante: item.variante || undefined,
                    gustos: item.gustos,
                    toppings: item.toppings,
                    aderezos: item.aderezos,
                    guarnicion: item.guarnicion,
                    carnes_extra: item.carnes_extra,
                    observacion: item.observacion
                }))
            };

            await api.post('/pedidos', orderData);
            
            setShowNewOrderModal(false);
            setNewOrder({ cliente: '', items: [] });
            fetchData(); // Recargar lista
            toast.success('Pedido registrado con éxito');
        } catch (error) {
            console.error('Error al confirmar pedido:', error);
            toast.error(error.response?.data?.message || 'Hubo un error al procesar la venta.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const filteredProducts = availableProducts.filter(p => {
        const matchesSearch = p.nombre.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = selectedCategory === 'Todas' || p.categoria === selectedCategory;
        return matchesSearch && matchesCategory;
    });

    // Lógica de filtrado de pedidos existentes
    const filteredOrders = useMemo(() => {
        const now = new Date();
        return pedidos.filter(order => {
            const orderDate = new Date(order.fecha);
            const diffTime = Math.abs(now - orderDate);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            if (filter === 'Hoy') return orderDate.toDateString() === now.toDateString();
            if (filter === '7d') return diffDays <= 7;
            if (filter === '30d') return diffDays <= 30;
            return true;
        });
    }, [filter, pedidos]);
    const handlePrintTicket = (pedido) => {
        // Crear un iframe oculto para la impresión si no existe
        let iframe = document.getElementById('print-iframe');
        if (!iframe) {
            iframe = document.createElement('iframe');
            iframe.id = 'print-iframe';
            iframe.style.position = 'absolute';
            iframe.style.width = '0px';
            iframe.style.height = '0px';
            iframe.style.border = 'none';
            document.body.appendChild(iframe);
        }

        const fechaFormat = new Date(pedido.fecha).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) + ' ' + 
                           new Date(pedido.fecha).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
        
        const currentOrigin = window.location.origin;
        const deliveryUrl = `${currentOrigin}/reparto?pedido=${pedido.id_pedido}&tenant=${user?.slug || 'pizzeria'}`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(deliveryUrl)}`;

        const addr = parseAddress(pedido.cliente_direccion);
        // Escapar los datos de texto: el cliente los escribe en la compra y se insertan en el HTML del ticket
        const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

        const html = `
            <html>
            <head>
                <title>Ticket #${pedido.id_pedido}</title>
                <style>
                    body { font-family: 'Courier New', Courier, monospace; width: 280px; font-size: 12px; margin: 0; padding: 10px; }
                    .center { text-align: center; }
                    .bold { font-weight: bold; }
                    .divider { border-top: 1px dashed #000; margin: 10px 0; }
                    .item { display: flex; justify-content: space-between; margin-bottom: 5px; }
                    .total { display: flex; justify-content: space-between; font-size: 16px; margin-top: 10px; }
                    .afip-placeholder { border: 1px solid #000; padding: 5px; margin-top: 15px; font-size: 10px; }
                    @media print { body { margin: 0; padding: 10px; } }
                </style>
            </head>
            <body>
                <div class="center bold" style="font-size: 18px;">${esc(user?.nombre || 'A-COMMERR ERP')}</div>
                <div class="center text-gray-500">${esc(user?.direccion || 'Florida, Vicente López')}</div>
                <div class="divider"></div>
                <div class="bold">ORDEN: #${pedido.id_pedido}</div>
                <div>FECHA: ${fechaFormat}</div>
                <div class="bold">MÉTODO: ${pedido.metodo_entrega === 'takeaway' ? 'RETIRO POR LOCAL 🛍️' : 'ENVÍO A DOMICILIO 🛵'}</div>
                <div>PAGO: ${pedido.metodo_pago === 'transferencia' ? `TRANSFERENCIA${Number(pedido.descuento_transferencia) > 0 ? ` (desc. $${Number(pedido.descuento_transferencia).toLocaleString()})` : ''}` : 'MERCADO PAGO'}</div>
                <div class="divider"></div>
                
                <div class="bold">CLIENTE:</div>
                <div>${esc(pedido.cliente_nombre || 'Cliente Mostrador')}</div>
                
                ${pedido.metodo_entrega !== 'takeaway' && pedido.cliente_direccion ? `
                    <div class="bold" style="margin-top: 5px;">DIRECCIÓN DE ENVÍO:</div>
                    <div>${esc(addr.calle)} ${esc(addr.altura)}</div>
                    ${(addr.piso || addr.depto) ? `<div>Piso: ${esc(addr.piso || '-')} | Depto: ${esc(addr.depto || '-')}</div>` : ''}
                    ${addr.cp ? `<div>Código Postal: ${esc(addr.cp)}</div>` : ''}
                    ${addr.observaciones ? `<div class="bold" style="margin-top: 5px;">NOTAS DE ENTREGA:</div><div style="font-style: italic;">${esc(addr.observaciones)}</div>` : ''}
                ` : ''}
                
                <div class="divider"></div>
                <div class="bold">PRODUCTOS:</div>
                ${pedido.detalle ? pedido.detalle.map(item => `
                    <div class="item">
                        <span class="bold">${item.cantidad}x ${esc(item.producto_nombre)}${item.variante ? ` (${esc(item.variante)})` : ''}</span>
                        <span>$${(item.cantidad * item.precio_unitario).toLocaleString()}</span>
                    </div>
                    ${lineasDetalle(item).map(l => `<div style="margin: -3px 0 4px 12px;">${esc(l)}</div>`).join('')}
                    ${Number(item.descuento) > 0 ? `<div class="item" style="margin: -3px 0 4px 12px;"><span>${esc(item.promo_nombre || 'Promo')}</span><span>-$${Number(item.descuento).toLocaleString()}</span></div>` : ''}
                `).join('') : 'Sin detalle'}

                <div class="divider"></div>
                ${Number(pedido.descuento_promociones) > 0 ? `<div class="item"><span>PROMOCIONES:</span><span>-$${Number(pedido.descuento_promociones).toLocaleString()}</span></div>` : ''}
                <div class="total bold">
                    <span>TOTAL:</span>
                    <span>$${parseFloat(pedido.total).toLocaleString()}</span>
                </div>
                
                <div class="divider"></div>
                
                ${pedido.metodo_entrega === 'takeaway' ? `
                <div class="center bold" style="margin-top: 15px; margin-bottom: 15px; border: 2px solid #000; padding: 12px; font-size: 14px; font-family: sans-serif;">
                    RETIRO POR LOCAL 🛍️
                </div>
                ` : `
                <!-- QR de Auto-Asignación para Repartidores -->
                <div class="center" style="margin-top: 15px; margin-bottom: 15px; border: 1px dashed #000; padding: 8px;">
                    <img src="${qrUrl}" alt="QR Asignar Reparto" style="width: 130px; height: 130px;" />
                    <p style="font-size: 8px; margin: 5px 0 0 0; font-weight: bold; font-family: sans-serif;">ESCANEAR PARA ASIGNAR REPARTO</p>
                </div>
                `}
 
                ${pedido.afip_estado === 'EMITIDA' ? `
                <div class="divider"></div>
                <div class="afip-placeholder center" style="border: 1px solid #000; padding: 8px; margin-top: 15px; font-size: 10px;">
                    <p class="bold" style="margin: 0; font-size: 11px;">COMPROBANTE AUTORIZADO</p>
                    <p style="margin: 5px 0; font-weight: bold; font-size: 11px;">NRO: ${pedido.afip_numero_factura}</p>
                    <p style="margin: 2px 0;">CAE: ${pedido.afip_cae}</p>
                    <p style="margin: 2px 0 8px 0;">VTO CAE: ${pedido.afip_cae_vto ? new Date(pedido.afip_cae_vto.split('T')[0] + 'T12:00:00').toLocaleDateString() : ''}</p>
                    <div class="center">
                        <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(pedido.afip_qr)}" style="width: 110px; height: 110px; display: block; margin: 0 auto;" />
                    </div>
                </div>
                ` : pedido.afip_estado === 'PENDING_RETRY' ? `
                <div class="divider"></div>
                <div class="center bold" style="border: 1px dashed #000; padding: 8px; margin-top: 15px; font-size: 10px;">
                    <p style="margin: 0; font-size: 11px; text-transform: uppercase;">Comprobante Provisorio</p>
                    <p style="margin: 4px 0 0 0; font-size: 8px; font-weight: normal; line-height: 1.2;">Factura electrónica pendiente de emisión en AFIP/ARCA.</p>
                </div>
                ` : ''}
                <div class="center" style="margin-top: 10px;">¡Gracias por tu compra!</div>
            </body>
            </html>
        `;

        const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
        iframeDoc.open();
        iframeDoc.write(html);
        iframeDoc.close();

        // Esperar a que se carguen todas las imágenes (como los códigos QR externos) antes de imprimir
        const images = iframeDoc.getElementsByTagName('img');
        let loadedCount = 0;
        const totalImages = images.length;
        let printTriggered = false;

        const wasFullscreen = !!document.fullscreenElement;

        const triggerPrint = () => {
            if (!printTriggered) {
                printTriggered = true;
                iframe.contentWindow.focus();
                iframe.contentWindow.print();

                // Intentar volver a pantalla completa automáticamente si estaba activa
                if (wasFullscreen) {
                    setTimeout(() => {
                        if (!document.fullscreenElement) {
                            document.documentElement.requestFullscreen().catch((err) => {
                                console.log("El navegador bloqueó la reactivación automática de pantalla completa:", err.message);
                            });
                        }
                    }, 500);
                }
            }
        };

        if (totalImages === 0) {
            triggerPrint();
        } else {
            const onImageLoad = () => {
                loadedCount++;
                if (loadedCount === totalImages) {
                    triggerPrint();
                }
            };

            for (let i = 0; i < totalImages; i++) {
                if (images[i].complete) {
                    onImageLoad();
                } else {
                    images[i].onload = onImageLoad;
                    images[i].onerror = onImageLoad; // Si alguna imagen falla, continuamos para no trabar la impresión
                }
            }

            // Fallback de seguridad: si las imágenes tardan más de 2 segundos en cargar, disparar la impresión de todas formas
            setTimeout(triggerPrint, 2000);
        }
    };

    const handleUpdateStatus = async (id_pedido, nuevoEstado) => {
        try {
            await api.put(`/pedidos/${id_pedido}/estado`, { estado: nuevoEstado });
            toast.success(`Pedido #${id_pedido} actualizado a: ${nuevoEstado}`);
            fetchData();
        } catch (error) {
            console.error('Error al actualizar el estado del pedido:', error);
            toast.error(error.response?.data?.message || 'No se pudo actualizar el estado del pedido.');
        }
    };

    // Transferencia rechazada o vencida, pero el local después vio la plata (o habló con el cliente)
    const handleConfirmarPagoIgual = async (pedido) => {
        if (!(await confirmar(`El pedido #${pedido.id_pedido} figura como "${pedido.estado}". ¿Confirmás que recibiste $${Number(pedido.total).toLocaleString('es-AR')}? El pedido pasa a preparación.`))) return;
        try {
            await api.post(`/pedidos/${pedido.id_pedido}/confirmar-pago`, {});
            fetchData(true);
        } catch (error) {
            toast.error(error.response?.data?.message || 'No se pudo confirmar el pago.');
        }
    };

    const handleRetryInvoice = async (id_pedido) => {
        try {
            await api.post(`/pedidos/${id_pedido}/facturar`);
            toast.success(`Factura emitida con éxito para el pedido #${id_pedido}`);
            fetchData();
        } catch (error) {
            console.error('Error al reintentar facturación:', error);
            const msg = error.response?.data?.details || error.response?.data?.message || 'Error al emitir la factura.';
            toast.error(`Error: ${msg}`);
        }
    };

    const filterOptions = [
        { label: 'Hoy', value: 'Hoy' },
        { label: 'Últimos 7 días', value: '7d' },
        { label: 'Últimos 30 días', value: '30d' },
        { label: 'Todos', value: 'Todos' },
    ];

    return (
        <div className="max-w-7xl mx-auto space-y-5 md:space-y-8 pb-10">
            {/* Header */}
            <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-6">
                <div>
                    <h1 className="text-2xl md:text-4xl font-black text-gray-800 tracking-tight">
                        Gestión de <span className="text-gold-600">Pedidos</span>
                    </h1>
                    <p className="text-gray-500 font-medium">Control total de ventas y despachos</p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 bg-slate-100 text-slate-600 px-4 py-2 md:px-5 md:py-3 rounded-2xl font-black text-xs md:text-sm uppercase tracking-widest border border-slate-200 shadow-sm">
                        <Package size={18} className="text-gold-500" />
                        {filteredOrders.length} {filter === 'Hoy' ? 'hoy' : 'encontrados'}
                    </div>
                    <button 
                        onClick={() => setShowNewOrderModal(true)}
                        className="hidden md:flex items-center gap-2 bg-gold-600 hover:bg-gold-700 text-white px-6 py-3 lg:px-8 lg:py-4 rounded-[2rem] font-black shadow-xl shadow-gold-100 transition-all hover:-translate-y-1 active:scale-95"
                    >
                        <Plus size={24} /> Nuevo Pedido
                    </button>
                </div>
            </header>

            {/* Modal Nuevo Pedido */}
            {showNewOrderModal && !isMobile && (
                <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-[3rem] shadow-2xl w-full max-w-6xl overflow-hidden animate-in fade-in zoom-in duration-300 h-[90vh] flex flex-col border border-white/20">
                        {/* Modal Header */}
                        <div className="bg-gold-600 p-5 lg:p-8 text-white flex justify-between items-center shrink-0">
                            <div className="flex items-center gap-4">
                                <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-sm">
                                    <ShoppingCart size={24} />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-black">Cargar Nuevo Pedido</h2>
                                    <p className="text-gold-100 text-sm font-bold opacity-80 uppercase tracking-widest">Venta por mostrador / Mesa</p>
                                </div>
                            </div>
                            <button onClick={() => setShowNewOrderModal(false)} className="bg-black/10 hover:bg-black/20 p-2 rounded-xl transition-all"><X size={24}/></button>
                        </div>

                        <div className="flex-1 min-h-0 overflow-hidden flex flex-col lg:flex-row">
                            {/* Columna Izquierda: Selección de Productos */}
                            <div className="flex-1 min-h-0 p-5 lg:p-8 lg:border-r border-gray-100 overflow-y-auto space-y-6">
                                <div className="space-y-4">
                                    <div className="relative">
                                        <Search className="absolute left-4 top-4 text-gray-400" size={20} />
                                        <input 
                                            type="text" 
                                            placeholder="Buscar producto..." 
                                            className="w-full pl-12 p-4 bg-gray-100 border-none rounded-2xl focus:ring-2 focus:ring-gold-500 outline-none font-bold"
                                            value={searchTerm}
                                            onChange={(e) => setSearchTerm(e.target.value)}
                                        />
                                    </div>

                                    <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                                        {categories.map(cat => (
                                            <button
                                                key={cat}
                                                onClick={() => setSelectedCategory(cat)}
                                                className={`px-5 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${
                                                    selectedCategory === cat
                                                    ? 'bg-slate-800 text-white shadow-lg shadow-slate-200'
                                                    : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                                                }`}
                                            >
                                                {cat}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {filteredProducts.map(prod => (
                                        <button
                                            key={prod.id_producto}
                                            onClick={() => addItemToOrder(prod)}
                                            disabled={!!prod.pausado}
                                            title={prod.pausado ? 'Producto pausado (sin stock)' : undefined}
                                            className="group bg-white border border-gray-100 p-4 rounded-3xl hover:border-gold-500 hover:shadow-lg transition-all text-left flex flex-col gap-3 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-gray-100 disabled:hover:shadow-none disabled:active:scale-100"
                                        >
                                            {prod.img ? (
                                                <img src={prod.img} className="w-full h-24 object-cover rounded-2xl" alt={prod.nombre} />
                                            ) : (
                                                <div className="w-full h-24 bg-gray-50 flex items-center justify-center rounded-2xl text-gray-300"><Package size={24}/></div>
                                            )}
                                            <div>
                                                <p className="font-black text-gray-800 leading-tight group-hover:text-gold-600 transition-colors uppercase text-sm">{prod.nombre}</p>
                                                <p className="text-gold-600 font-black mt-1">
                                                    {prod.pausado ? <span className="text-amber-600 text-xs uppercase">Pausado · sin stock</span> : `$${parseFloat(prod.precio).toLocaleString()}`}
                                                </p>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Columna Derecha: Detalle del Pedido Actual */}
                            <div className="w-full lg:w-[420px] max-h-[50%] lg:max-h-none min-h-0 bg-gray-50/50 p-5 lg:p-8 flex flex-col border-t lg:border-t-0 lg:border-l border-gray-100">
                                <h3 className="text-xs font-black text-gray-400 mb-4 lg:mb-6 uppercase tracking-widest flex items-center gap-2">
                                    <ShoppingCart size={14}/> Detalle del Pedido Actual
                                </h3>


                                <div className="flex-1 min-h-0 overflow-y-auto mb-4 lg:mb-8 pr-2 custom-scrollbar">
                                    {newOrder.items.length === 0 ? (
                                        <div className="h-full border-4 border-dashed border-gray-100/80 rounded-[3rem] flex flex-col items-center justify-center p-6 lg:p-12 text-center bg-gray-50/30">
                                            <ShoppingCart size={80} className="hidden lg:block text-gray-100 mb-8 animate-pulse" />
                                            <p className="text-xs font-black text-gray-300 uppercase tracking-[0.3em] leading-loose">
                                                Tu pedido está<br/>
                                                <span className="text-gold-200 font-black">esperando</span>
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            {newOrder.items.map(item => (
                                                <div key={item.key} className="bg-white p-4 lg:p-6 rounded-[2rem] shadow-sm border border-gray-100 flex items-center justify-between group animate-in slide-in-from-right-3">
                                                    <div className="flex flex-col flex-1">
                                                        <span className="text-base font-black text-gray-800 uppercase tracking-tighter line-clamp-1">
                                                            {item.nombre}{item.variante && <span className="text-gray-400"> ({item.variante})</span>}
                                                        </span>
                                                        {item.detalleTexto.map(l => (
                                                            <span key={l} className="text-xs font-bold text-gray-500">{l}</span>
                                                        ))}
                                                        {item.observacion && <span className="text-xs font-bold text-amber-700">“{item.observacion}”</span>}
                                                        <div className="flex items-center gap-2 mt-1">
                                                            <span className="bg-gold-100 text-gold-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter">x{item.cantidad}</span>
                                                            <span className="text-xs font-bold text-gray-400">Total: <span className="text-slate-800">${(parseFloat(item.precio) * item.cantidad).toLocaleString()}</span></span>
                                                        </div>
                                                    </div>
                                                    <button 
                                                        onClick={() => removeItemFromOrder(item.key)}  
                                                        className="ml-4 p-4 text-red-100 group-hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all"
                                                        title="Eliminar"
                                                    >
                                                        <Trash2 size={24} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="bg-white p-4 lg:p-6 rounded-[2rem] shadow-sm border border-gray-100 space-y-3 lg:space-y-4 shrink-0">
                                    <div className="flex justify-between items-center text-gray-400 uppercase tracking-[0.2em] font-black text-[10px]">
                                        <span>Subtotal</span>
                                        <span>${calculateTotal().toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center border-t border-gray-50 pt-4">
                                        <span className="text-gray-800 font-black text-[10px] uppercase tracking-widest">Total</span>
                                        <span className="text-2xl font-black text-gold-600 tracking-tight">${calculateTotal().toLocaleString()}</span>
                                    </div>
                                    <button 
                                        onClick={handleConfirmOrder}
                                        disabled={newOrder.items.length === 0 || isSubmitting}
                                        className={`w-full py-4 rounded-2xl font-black text-base transition-all shadow-xl flex items-center justify-center gap-2 ${
                                            newOrder.items.length === 0 || isSubmitting
                                            ? 'bg-gray-100 text-gray-300 cursor-not-allowed shadow-none' 
                                            : 'bg-gold-600 text-white hover:bg-gold-700 shadow-gold-100'
                                        }`}
                                    >
                                        <DollarSign size={20} /> {isSubmitting ? 'Procesando...' : 'Confirmar Pedido'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {armando && (
                <ArmarItemModal product={armando} onAgregar={agregarItem} onClose={() => setArmando(null)} />
            )}

            <AvisoModoPruebaPedidosYa />

            <PagosPorVerificar pedidos={pedidos} onCambio={() => fetchData(true)} />

            {/* Barra de Filtros */}
            <div className="bg-white p-2 md:p-3 rounded-3xl shadow-sm border border-gray-100 grid grid-cols-2 sm:inline-flex sm:flex-wrap gap-2 w-full sm:w-auto">
                {filterOptions.map((opt) => (
                    <button
                        key={opt.value}
                        onClick={() => setFilter(opt.value)}
                        className={`px-4 md:px-8 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all ${filter === opt.value
                                ? 'bg-gold-600 text-white shadow-xl shadow-gold-100'
                                : 'text-gray-400 hover:bg-gray-50 hover:text-gray-600'
                            }`}
                    >
                        {opt.label}
                    </button>
                ))}
            </div>

            {/* Lista de Pedidos Actuales */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 lg:gap-8">
                {loading ? (
                    <div className="col-span-full py-32 text-center text-gray-400">
                         <div className="animate-bounce mb-4 text-gold-500"><ShoppingCart size={40} className="mx-auto" /></div>
                         <p className="font-black uppercase tracking-widest text-sm text-gray-400">Cargando las ventas...</p>
                    </div>
                ) : filteredOrders.length > 0 ? (
                    filteredOrders.map((pedido) => (
                        <div key={pedido.id_pedido} className="group bg-white rounded-3xl md:rounded-[2.5rem] shadow-sm border border-gray-100 overflow-hidden flex flex-col hover:shadow-2xl hover:shadow-gray-200/50 transition-all duration-300 border-t-8 border-t-gold-500">
                            <div className="p-5 md:p-8 flex-1">
                                <div className="flex justify-between items-start gap-3 mb-5 md:mb-6">
                                    <div className="flex flex-col">
                                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1">Orden de Compra</span>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-black text-slate-800 tracking-tight">#{pedido.id_pedido}</span>
                                            <span className={`px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider ${
                                                pedido.estado === 'Aprobado' || pedido.estado === 'Listo para retirar' || pedido.estado === 'Entregado' ? 'bg-green-100 text-green-700' :
                                                pedido.estado === 'Rechazado' || pedido.estado === 'Pago no confirmado' || pedido.estado === 'Vencido' ? 'bg-red-100 text-red-700' :
                                                'bg-yellow-100 text-yellow-700'
                                            }`}>
                                                {pedido.estado}
                                            </span>
                                            {pedido.metodo_pago === 'transferencia' && (
                                                <span className="px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-100 text-emerald-700">
                                                    Transferencia
                                                </span>
                                            )}
                                            {pedido.metodo_entrega === 'takeaway' && (
                                                <span className="px-4 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider bg-purple-100 text-purple-700">
                                                    Retiro 🛍️
                                                </span>
                                            )}
                                            {pedido.afip_estado === 'EMITIDA' && (
                                                <span className="px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-700" title={`Factura Nro: ${pedido.afip_numero_factura}`}>
                                                    Factura Emitida 🧾
                                                </span>
                                            )}
                                            {pedido.afip_estado === 'PENDING_RETRY' && (
                                                <span className="px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-700 cursor-help animate-pulse" title={`AFIP caído, reintentando automáticamente en segundo plano. Error: ${pedido.afip_error}`}>
                                                    Factura Pendiente ⏳
                                                </span>
                                            )}
                                            {pedido.afip_estado === 'ERROR' && (
                                                <span className="px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-red-100 text-red-700 cursor-help" title={`Error: ${pedido.afip_error}`}>
                                                    Error Factura ⚠️
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center shrink-0 text-slate-500 text-[10px] font-black bg-slate-50 px-3 py-1.5 rounded-full uppercase tracking-tighter">
                                        <Clock size={12} className="mr-1.5 text-gold-500" /> {new Date(pedido.fecha).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' })}
                                    </div>
                                </div>

                                <div className="flex items-center gap-4 mb-5 md:mb-6">
                                    <div className="w-12 h-12 shrink-0 bg-gold-100 rounded-2xl flex items-center justify-center text-gold-600">
                                        <User size={24} />
                                    </div>
                                    <div>
                                        <h3 className="font-black text-gray-800 text-lg md:text-xl leading-tight break-words">{pedido.cliente_nombre || 'Cliente Mostrador'}</h3>
                                        <p className="text-[10px] text-gray-400 uppercase tracking-widest font-black flex items-center gap-1.5 mt-0.5">
                                            <Calendar size={10} /> {new Date(pedido.fecha).toLocaleDateString()}
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-3 mb-6 md:mb-8 bg-gray-50/50 p-4 md:p-6 rounded-[1.5rem] border border-gray-100/50 max-h-40 overflow-y-auto custom-scrollbar">
                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Resumen de Productos</p>
                                    {pedido.detalle && pedido.detalle.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-start gap-3 text-sm">
                                            <span className="text-gray-600 font-bold">
                                                <span className="text-gold-600">x{item.cantidad}</span> {item.producto_nombre}
                                                {item.variante && <span className="text-gray-400"> ({item.variante})</span>}
                                                {lineasDetalle(item).map(l => (
                                                    <span key={l} className={`block text-xs font-medium pl-6 ${l.startsWith('Obs:') ? 'text-amber-700' : 'text-gray-500'}`}>{l}</span>
                                                ))}
                                                {Number(item.descuento) > 0 && (
                                                    <span className="block text-xs font-bold pl-6 text-green-700">
                                                        {item.promo_nombre || 'Promo'}: -${Number(item.descuento).toLocaleString()}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="text-gray-400 font-bold text-xs">${parseFloat(item.precio_unitario).toLocaleString()}</span>
                                        </div>
                                    ))}
                                </div>

                                {Number(pedido.descuento_promociones) > 0 && (
                                    <div className="flex justify-between items-center px-2 mb-2 text-green-700">
                                        <span className="font-black text-[10px] uppercase tracking-[0.2em]">Promociones</span>
                                        <span className="font-black">-${Number(pedido.descuento_promociones).toLocaleString()}</span>
                                    </div>
                                )}
                                <div className="flex justify-between items-center px-2">
                                    <span className="text-gray-400 font-black text-[10px] uppercase tracking-[0.2em]">Total Cobrado</span>
                                    <span className="text-2xl md:text-3xl font-black text-slate-900 tracking-tighter">${parseFloat(pedido.total).toLocaleString()}</span>
                                </div>
                            </div>

                            <div className="p-4 md:p-6 bg-gray-50/30 border-t border-gray-100 space-y-2">
                                {pedido.metodo_pago === 'transferencia' && (pedido.estado === 'Pago no confirmado' || pedido.estado === 'Vencido') && (
                                    <button
                                        onClick={() => handleConfirmarPagoIgual(pedido)}
                                        className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-emerald-100"
                                    >
                                        <CheckCircle2 size={16} /> Confirmar pago igual
                                    </button>
                                )}

                                {pedido.proveedor_envio === 'pedidosya' && pedido.metodo_entrega !== 'takeaway' && (
                                    <EnvioPedidosYa pedido={pedido} onCambio={() => fetchData(true)} />
                                )}

                                {pedido.metodo_entrega === 'takeaway' && (
                                    <>
                                        {(pedido.estado === 'Pendiente' || pedido.estado === 'Preparando' || pedido.estado === 'En preparación' || pedido.estado === 'Aprobado') && (
                                            <button 
                                                onClick={() => handleUpdateStatus(pedido.id_pedido, 'Listo para retirar')}
                                                disabled={pedido.estado === 'Pendiente'}
                                                className={`w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg ${
                                                    pedido.estado === 'Pendiente'
                                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none border border-slate-200'
                                                    : 'bg-gold-600 hover:bg-gold-700 text-white active:scale-95 shadow-gold-100'
                                                }`}
                                            >
                                                <Package size={16} /> {pedido.estado === 'Pendiente' ? 'Pendiente de Pago' : 'Listo para retirar'}
                                            </button>
                                        )}
                                        {pedido.estado === 'Listo para retirar' && (
                                            <button 
                                                onClick={() => handleUpdateStatus(pedido.id_pedido, 'Entregado')}
                                                className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-green-100"
                                            >
                                                <CheckCircle2 size={16} /> Entregar Pedido
                                            </button>
                                        )}
                                    </>
                                )}

                                {(pedido.afip_estado === 'ERROR' || pedido.afip_estado === 'PENDING_RETRY') && (
                                    <button 
                                        onClick={() => handleRetryInvoice(pedido.id_pedido)}
                                        className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-red-100"
                                    >
                                        <Hash size={16} /> Reintentar Factura ARCA
                                    </button>
                                )}

                                <button 
                                    onClick={() => handlePrintTicket(pedido)}
                                    className="w-full flex items-center justify-center gap-2 bg-slate-800 hover:bg-black text-white py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-slate-100"
                                >
                                    <Printer size={16} /> Imprimir Ticket
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="col-span-full py-16 md:py-32 px-4 text-center bg-gray-50/50 rounded-[3rem] border-4 border-dashed border-gray-100">
                        <Package size={64} className="mx-auto text-gray-200 mb-6" />
                        <h4 className="text-xl font-black text-gray-400 uppercase tracking-widest">Sin ventas registradas</h4>
                        <p className="text-gray-400 font-bold text-sm">{isMobile ? 'Los pedidos nuevos van a aparecer acá' : 'Cargá un nuevo pedido para empezar'}</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Orders;