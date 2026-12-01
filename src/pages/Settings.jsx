import { confirmar } from '../utils/feedback';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Save, ShieldCheck, Key, Palette, Image as ImageIcon, Loader2, Phone, Truck, Database, DollarSign, Link, FileText, Copy, Check, Clock, Upload, Trash2, Landmark, AlertTriangle, Sparkles } from 'lucide-react';
import api from '../api/axiosConfig';
import HorariosConfig from '../components/HorariosConfig';
import ConfigPedidosYa from '../components/ConfigPedidosYa';
import LogoPedidosYa, { ROJO_PEDIDOSYA } from '../components/LogoPedidosYa';
import { useAuth } from '../context/AuthContext';

const LOGO_TIPOS = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

const CVU_RE = /^\d{22}$/;
const ALIAS_RE = /^[A-Za-z0-9.-]{6,20}$/;
// Qué falta para poder cobrar por transferencia (null = está todo)
const faltanteTransferencia = (c) => {
    const cvu = String(c.cvu || '').replace(/[\s-]/g, '');
    const alias = String(c.alias || '').trim();
    if (!cvu && !alias) return 'Cargá tu CVU/CBU o tu alias para poder activarla.';
    if (!String(c.transferencia_titular || '').trim()) return 'Cargá el titular de la cuenta para poder activarla.';
    if (cvu && !CVU_RE.test(cvu)) return 'El CVU/CBU tiene que tener 22 números.';
    if (alias && !ALIAS_RE.test(alias)) return 'El alias tiene que tener entre 6 y 20 caracteres (letras, números, punto o guion).';
    return null;
};
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const BANNER_TIPOS = ['image/png', 'image/jpeg', 'image/webp'];
const BANNER_MAX_BYTES = 4 * 1024 * 1024;

const SECCIONES = [
    { id: 'horarios', label: 'Horarios y estado del local', icon: Clock },
    { id: 'branding', label: 'Branding y diseño', icon: Palette },
    { id: 'contacto', label: 'Redes y contacto', icon: Phone },
    { id: 'mercadopago', label: 'Mercado Pago', icon: Key },
    { id: 'transferencia', label: 'Transferencia', icon: Landmark },
    { id: 'envio', label: 'Envío y logística', icon: Truck },
    { id: 'inventario', label: 'Inventario', icon: Database },
    { id: 'facturacion', label: 'Facturación ARCA', icon: FileText }
];

const Settings = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const seccion = SECCIONES.some(s => s.id === searchParams.get('seccion')) ? searchParams.get('seccion') : 'horarios';
    const { user, token, login } = useAuth();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [config, setConfig] = useState({
        nombre: '',
        logo_url: '',
        color_primario: '',
        color_secundario: '',
        whatsapp: '',
        instagram: '',
        facebook: '',
        mp_public_key: '',
        mp_access_token: '',
        costo_envio: 0,
        envio_gratis_desde: '',
        acepta_delivery: true,
        acepta_retiro: true,
        acepta_transferencia: false,
        transferencia_titular: '',
        transferencia_instrucciones: '',
        transferencia_descuento_pct: 0,
        transferencia_plazo_min: 60,
        direccion: '',
        ciudad: '',
        control_insumos: true,
        cvu: '',
        alias: '',
        afip_cuit: '',
        afip_punto_venta: '',
        afip_condicion_iva: '',
        afip_habilitado: false,
        afip_clave_fiscal: '',
        mp_oauth_user_id: '',
        codigos_postales: '',
        has_afip_cert: false,
        has_afip_key: false
    });
    const [message, setMessage] = useState({ type: '', text: '' });
    const [copied, setCopied] = useState(false);
    const [copiedTienda, setCopiedTienda] = useState(false);
    const [subiendoLogo, setSubiendoLogo] = useState(false);
    const [logoMsg, setLogoMsg] = useState({ type: '', text: '' });
    const [subiendoBanner, setSubiendoBanner] = useState(false);
    const [bannerMsg, setBannerMsg] = useState({ type: '', text: '' });
    const [transfGuardada, setTransfGuardada] = useState(false); // cómo estaba guardado (para pedir confirmación al activarla)
    const [transfMsg, setTransfMsg] = useState('');

    useEffect(() => {
        fetchConfig();
    }, []);

    const fetchConfig = async () => {
        try {
            const response = await api.get('/admin/config-details');
            setConfig(response.data);
            setTransfGuardada(!!response.data.acepta_transferencia);
        } catch (error) {
            console.error('Error al cargar config:', error);
            setMessage({ type: 'error', text: 'Error al cargar la configuración' });
        } finally {
            setLoading(false);
        }
    };

    const aplicarLogo = (logo_url) => {
        setConfig(prev => ({ ...prev, logo_url }));
        login({ ...user, logo_url }, token); // actualiza el menú lateral al instante
    };

    const handleBannerChange = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!BANNER_TIPOS.includes(file.type)) {
            setBannerMsg({ type: 'error', text: 'Formato no válido. Subí una imagen PNG, JPG o WEBP.' });
            return;
        }
        if (file.size > BANNER_MAX_BYTES) {
            setBannerMsg({ type: 'error', text: 'La portada pesa más de 4 MB. Elegí una imagen más liviana.' });
            return;
        }
        const form = new FormData();
        form.append('banner', file);
        try {
            setSubiendoBanner(true);
            setBannerMsg({ type: '', text: '' });
            const response = await api.put('/admin/banner', form, { headers: { 'Content-Type': 'multipart/form-data' } });
            setConfig(prev => ({ ...prev, banner_url: response.data.banner_url }));
            setBannerMsg({ type: 'success', text: 'Portada actualizada.' });
        } catch (error) {
            console.error('Error al subir la portada:', error);
            setBannerMsg({ type: 'error', text: error.response?.data?.message || 'No se pudo subir la portada.' });
        } finally {
            setSubiendoBanner(false);
        }
    };

    const handleBannerRemove = async () => {
        if (!(await confirmar('¿Quitar la portada de tu tienda?'))) return;
        try {
            setSubiendoBanner(true);
            setBannerMsg({ type: '', text: '' });
            await api.delete('/admin/banner');
            setConfig(prev => ({ ...prev, banner_url: null }));
            setBannerMsg({ type: 'success', text: 'Portada quitada.' });
        } catch (error) {
            console.error('Error al quitar la portada:', error);
            setBannerMsg({ type: 'error', text: error.response?.data?.message || 'No se pudo quitar la portada.' });
        } finally {
            setSubiendoBanner(false);
        }
    };

    const handleLogoChange = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // permite volver a elegir el mismo archivo
        if (!file) return;
        if (!LOGO_TIPOS.includes(file.type)) {
            setLogoMsg({ type: 'error', text: 'Formato no válido. Subí una imagen PNG, JPG, WEBP o SVG.' });
            return;
        }
        if (file.size > LOGO_MAX_BYTES) {
            setLogoMsg({ type: 'error', text: 'El logo pesa más de 2 MB. Elegí una imagen más liviana.' });
            return;
        }

        const form = new FormData();
        form.append('logo', file);
        try {
            setSubiendoLogo(true);
            setLogoMsg({ type: '', text: '' });
            const response = await api.put('/admin/logo', form, { headers: { 'Content-Type': 'multipart/form-data' } });
            aplicarLogo(response.data.logo_url);
            setLogoMsg({ type: 'success', text: 'Logo actualizado.' });
        } catch (error) {
            console.error('Error al subir el logo:', error);
            setLogoMsg({ type: 'error', text: error.response?.data?.message || 'No se pudo subir el logo.' });
        } finally {
            setSubiendoLogo(false);
        }
    };

    const handleLogoRemove = async () => {
        if (!(await confirmar('¿Quitar el logo de tu tienda?'))) return;
        try {
            setSubiendoLogo(true);
            setLogoMsg({ type: '', text: '' });
            await api.delete('/admin/logo');
            aplicarLogo(null);
            setLogoMsg({ type: 'success', text: 'Logo quitado.' });
        } catch (error) {
            console.error('Error al quitar el logo:', error);
            setLogoMsg({ type: 'error', text: error.response?.data?.message || 'No se pudo quitar el logo.' });
        } finally {
            setSubiendoLogo(false);
        }
    };

    // Métodos de entrega (la base devuelve 1/0). El local tiene que ofrecer al menos uno.
    // Transferencia: no se puede activar con los datos de cobro incompletos.
    // La primera vez se pide confirmar que el local entiende que va a verificar cada cobro.
    const aceptaTransferencia = !!config.acepta_transferencia;
    const toggleTransferencia = async (activar) => {
        setTransfMsg('');
        if (!activar) {
            setConfig({ ...config, acepta_transferencia: false });
            return;
        }
        const falta = faltanteTransferencia(config);
        if (falta) {
            setTransfMsg(falta);
            return;
        }
        if (!transfGuardada && !(await confirmar('Entendido: voy a confirmar cada cobro por transferencia revisando mi banco o billetera antes de preparar el pedido.'))) {
            return;
        }
        setConfig({ ...config, acepta_transferencia: true });
    };

    const aceptaDelivery = !!(config.acepta_delivery ?? true);
    const aceptaRetiro = !!(config.acepta_retiro ?? true);
    const decoracionesActivas = [true, 1, '1', 'true'].includes(config.decoraciones_temporada ?? 1);
    const proveedorEnvio = config.pedidosya_disponible && config.envio_proveedor === 'pedidosya' ? 'pedidosya' : 'propio';
    const setMetodoEntrega = (campo, valor) => {
        const otro = campo === 'acepta_delivery' ? aceptaRetiro : aceptaDelivery;
        if (!valor && !otro) {
            setMessage({ type: 'error', text: 'Tu local tiene que ofrecer al menos un método de entrega: envío a domicilio o retiro.' });
            return;
        }
        setMessage({ type: '', text: '' });
        setConfig({ ...config, [campo]: valor });
    };

    const handleCopyMasterCuit = () => {
        if (!config.afip_master_cuit) return;
        navigator.clipboard.writeText(config.afip_master_cuit);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const urlTienda = user?.slug ? `https://acommerr.store/${user.slug}` : '';
    const handleCopyUrlTienda = () => {
        if (!urlTienda) return;
        navigator.clipboard.writeText(urlTienda);
        setCopiedTienda(true);
        setTimeout(() => setCopiedTienda(false), 2000);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setMessage({ type: '', text: '' });

        try {
            await api.put('/admin/config', config);
            setMessage({ type: 'success', text: '¡Configuración guardada con éxito!' });
            login({
                ...user,
                nombre: config.nombre,
                logo_url: config.logo_url,
                color_primario: config.color_primario,
                color_secundario: config.color_secundario,
                direccion: config.direccion,
                ciudad: config.ciudad
            }, token);
            // Recargar la página para aplicar cambios visuales si los hay
            setTimeout(() => window.location.reload(), 1500);
        } catch (error) {
            console.error('Error al guardar:', error);
            setMessage({ type: 'error', text: error.response?.data?.message || 'No se pudo guardar la configuración' });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <Loader2 className="animate-spin text-gold-600" size={32} />
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500 pb-10">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                <div>
                    <h1 className="text-3xl font-black text-gray-800 tracking-tight italic uppercase">Configuración</h1>
                    <p className="text-gray-500 font-bold uppercase text-xs tracking-widest mt-1">Personalizá tu negocio/pizzería y métodos de pago</p>
                </div>
                {seccion !== 'horarios' && <button
                    type="submit"
                    disabled={saving}
                    className="bg-gold-600 hover:bg-gold-700 text-white px-8 py-3.5 rounded-2xl font-black text-base shadow-xl shadow-gold-100 transition-all active:scale-95 flex items-center gap-3 disabled:opacity-50 cursor-pointer"
                >
                    {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                    {saving ? 'Guardando...' : 'Guardar Cambios'}
                </button>}
            </div>

            {message.text && (
                <div className={`p-4 rounded-2xl font-bold flex items-center gap-3 animate-in slide-in-from-top-4 ${
                    message.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                }`}>
                    <ShieldCheck size={20} />
                    {message.text}
                </div>
            )}

            {urlTienda && (
                <div className="bg-white p-5 rounded-[2rem] border border-gray-100 shadow-sm flex flex-col md:flex-row md:items-center gap-3">
                    <div className="flex items-center gap-2 shrink-0">
                        <Link className="text-gold-600" size={18} />
                        <span className="text-xs font-black uppercase tracking-widest text-gray-500">Tu tienda</span>
                    </div>
                    <a
                        href={urlTienda}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-0 truncate font-bold text-gray-800 hover:text-gold-600 transition-colors"
                    >
                        {urlTienda}
                    </a>
                    <button
                        type="button"
                        onClick={handleCopyUrlTienda}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gray-900 text-white text-sm font-black active:scale-95 transition-all cursor-pointer"
                    >
                        {copiedTienda ? <Check size={14} /> : <Copy size={14} />}
                        {copiedTienda ? 'Copiado' : 'Copiar link'}
                    </button>
                </div>
            )}

            {/* Secciones: grilla de 4 columnas (8 secciones = 2 filas), sin scroll lateral */}
            <nav className="grid grid-cols-4 gap-2" aria-label="Secciones de configuración">
                {SECCIONES.map(({ id, label, icon }) => {
                    const Icon = icon;
                    return (
                    <button
                        key={id}
                        type="button"
                        onClick={() => setSearchParams({ seccion: id }, { replace: true })}
                        aria-current={seccion === id ? 'page' : undefined}
                        className={`flex items-center gap-2 px-3 lg:px-4 py-2.5 min-h-12 rounded-2xl text-xs lg:text-sm text-left leading-tight font-black border-2 transition-all cursor-pointer ${
                            seccion === id
                                ? 'bg-gray-900 border-gray-900 text-white shadow-lg'
                                : 'bg-white border-gray-100 text-gray-500 hover:border-gray-200 hover:text-gray-800'
                        }`}
                    >
                        <Icon size={16} className="shrink-0" />
                        <span>{label}</span>
                    </button>
                    );
                })}
            </nav>

            {seccion === 'horarios' && <HorariosConfig />}

            <div>
                
                {/* Branding */}
                {seccion === 'branding' && (
                <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                        <Palette className="text-gold-600" size={20} /> Branding y Diseño
                    </h2>
                    
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Nombre del Local</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-gold-600 outline-none font-bold"
                                value={config.nombre}
                                onChange={(e) => setConfig({...config, nombre: e.target.value})}
                                required
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Logo</label>
                            <div className="flex items-center gap-4">
                                <div className="w-20 h-20 shrink-0 rounded-2xl border-2 border-gray-100 bg-gray-50 flex items-center justify-center overflow-hidden">
                                    {config.logo_url ? (
                                        <img src={config.logo_url} alt="Logo actual" className="w-full h-full object-contain p-1.5" />
                                    ) : (
                                        <ImageIcon className="text-gray-300" size={28} />
                                    )}
                                </div>
                                <div className="flex flex-col items-start gap-2 min-w-0">
                                    <div className="flex flex-wrap gap-2">
                                        <label className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs transition-all focus-within:ring-2 focus-within:ring-gold-500 focus-within:ring-offset-2 ${subiendoLogo ? 'bg-gray-100 text-gray-400 cursor-wait' : 'bg-gray-900 text-white hover:bg-gray-700 cursor-pointer'}`}>
                                            {subiendoLogo ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}
                                            {subiendoLogo ? 'Subiendo...' : config.logo_url ? 'Cambiar logo' : 'Subir logo'}
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                                className="sr-only"
                                                disabled={subiendoLogo}
                                                onChange={handleLogoChange}
                                            />
                                        </label>
                                        {config.logo_url && (
                                            <button
                                                type="button"
                                                onClick={handleLogoRemove}
                                                disabled={subiendoLogo}
                                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs text-red-600 hover:bg-red-50 transition-all disabled:opacity-40 cursor-pointer"
                                            >
                                                <Trash2 size={14} /> Quitar
                                            </button>
                                        )}
                                    </div>
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tight">PNG, JPG, WEBP o SVG · máximo 2 MB</p>
                                    {logoMsg.text && (
                                        <p role="status" className={`text-xs font-bold ${logoMsg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>{logoMsg.text}</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Portada de la tienda</label>
                            <div className="w-full aspect-[16/6] rounded-2xl border-2 border-gray-100 bg-gray-50 flex items-center justify-center overflow-hidden">
                                {config.banner_url ? (
                                    <img src={config.banner_url} alt="Portada actual" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="text-center text-gray-300">
                                        <ImageIcon className="mx-auto" size={32} />
                                        <p className="text-[10px] font-black uppercase tracking-widest mt-1">Sin portada</p>
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <label className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs transition-all focus-within:ring-2 focus-within:ring-gold-500 focus-within:ring-offset-2 ${subiendoBanner ? 'bg-gray-100 text-gray-400 cursor-wait' : 'bg-gray-900 text-white hover:bg-gray-700 cursor-pointer'}`}>
                                    {subiendoBanner ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}
                                    {subiendoBanner ? 'Subiendo...' : config.banner_url ? 'Cambiar portada' : 'Subir portada'}
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="sr-only"
                                        disabled={subiendoBanner}
                                        onChange={handleBannerChange}
                                    />
                                </label>
                                {config.banner_url && (
                                    <button
                                        type="button"
                                        onClick={handleBannerRemove}
                                        disabled={subiendoBanner}
                                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs text-red-600 hover:bg-red-50 transition-all disabled:opacity-40 cursor-pointer"
                                    >
                                        <Trash2 size={14} /> Quitar
                                    </button>
                                )}
                            </div>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tight">Se muestra arriba del menú · horizontal, ideal 1920×600 · PNG, JPG o WEBP · máximo 4 MB</p>
                            {bannerMsg.text && (
                                <p role="status" className={`text-xs font-bold ${bannerMsg.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>{bannerMsg.text}</p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Color Principal</label>
                                <div className="flex gap-4 items-center">
                                    <input
                                        type="color"
                                        className="w-12 h-12 rounded-xl border-2 border-gray-100 p-1 cursor-pointer"
                                        value={config.color_primario || '#ff5b00'}
                                        onChange={(e) => setConfig({...config, color_primario: e.target.value})}
                                    />
                                    <span className="font-mono font-bold text-gray-500 text-xs">{config.color_primario || '#ff5b00'}</span>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Color Secundario</label>
                                <div className="flex gap-4 items-center">
                                    <input
                                        type="color"
                                        className="w-12 h-12 rounded-xl border-2 border-gray-100 p-1 cursor-pointer"
                                        value={config.color_secundario || '#083d5a'}
                                        onChange={(e) => setConfig({...config, color_secundario: e.target.value})}
                                    />
                                    <span className="font-mono font-bold text-gray-500 text-xs">{config.color_secundario || '#083d5a'}</span>
                                </div>
                            </div>
                        </div>

                        {config.decoraciones_disponible && (
                            <label className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer select-none transition-all ${decoracionesActivas ? 'border-gold-300 bg-gold-50/60' : 'border-gray-100 bg-gray-50'}`}>
                                <input
                                    type="checkbox"
                                    className="mt-0.5 w-5 h-5 rounded text-gold-600 focus:ring-gold-500 border-gray-300 cursor-pointer"
                                    checked={decoracionesActivas}
                                    onChange={(e) => setConfig({ ...config, decoraciones_temporada: e.target.checked ? 1 : 0 })}
                                />
                                <span className="flex flex-col">
                                    <span className="font-black text-gray-800 text-sm flex items-center gap-1.5"><Sparkles size={14} className="text-gold-600" /> Decoraciones de temporada</span>
                                    <span className="text-[11px] text-gray-500 font-bold">En fechas especiales (Navidad, Año Nuevo, Día de la Madre…) tu tienda muestra una cinta con un saludo y un efecto breve al entrar. No cambia tus colores ni tu logo.</span>
                                    <span className={`text-[10px] font-black uppercase mt-1 ${decoracionesActivas ? 'text-green-600' : 'text-gray-400'}`}>{decoracionesActivas ? 'Activado' : 'Desactivado'}</span>
                                </span>
                            </label>
                        )}
                    </div>
                </div>
                )}

                {/* Redes Sociales y Contacto */}
                {seccion === 'contacto' && (
                <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                        <Phone className="text-green-600" size={20} /> Redes y Contacto
                    </h2>
                    
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Número de WhatsApp</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-green-600 outline-none font-bold"
                                value={config.whatsapp}
                                onChange={(e) => setConfig({...config, whatsapp: e.target.value})}
                                placeholder="Ej: 5491112345678"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Link de Instagram</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-pink-600 outline-none font-bold text-sm"
                                value={config.instagram}
                                onChange={(e) => setConfig({...config, instagram: e.target.value})}
                                placeholder="https://instagram.com/tu_pizzeria"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Link de Facebook</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-blue-700 outline-none font-bold text-sm"
                                value={config.facebook}
                                onChange={(e) => setConfig({...config, facebook: e.target.value})}
                                placeholder="https://facebook.com/tu_pizzeria"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Dirección del Local</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-green-600 outline-none font-bold text-sm"
                                value={config.direccion || ''}
                                onChange={(e) => setConfig({...config, direccion: e.target.value})}
                                placeholder="Ej: Florida 550"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Ciudad</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-green-600 outline-none font-bold text-sm"
                                value={config.ciudad || ''}
                                onChange={(e) => setConfig({...config, ciudad: e.target.value})}
                                placeholder="Ej: Vicente López, Buenos Aires"
                            />
                        </div>
                    </div>

                </div>
                )}

                {/* Mercado Pago */}
                {seccion === 'mercadopago' && (
                <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                        <Key className="text-blue-600" size={20} /> Mercado Pago
                    </h2>
                    
                    <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100 space-y-2">
                        <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest flex items-center gap-1">
                            <ShieldCheck size={12} /> Configuración Segura
                        </p>
                        <p className="text-xs text-blue-700 leading-relaxed font-medium">
                            Estas llaves son necesarias para recibir los pagos directamente en tu cuenta de Mercado Pago.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Public Key (APP_USR-...)</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-blue-600 outline-none font-mono text-sm"
                                value={config.mp_public_key}
                                onChange={(e) => setConfig({...config, mp_public_key: e.target.value})}
                                placeholder="APP_USR-xxxx-xxxx-xxxx-xxxx"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Access Token (APP_USR-...)</label>
                            <input
                                type="password"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-blue-600 outline-none font-mono text-sm"
                                value={config.mp_access_token}
                                onChange={(e) => setConfig({...config, mp_access_token: e.target.value})}
                                placeholder="APP_USR-xxxxxxxxxxxxxxxxxxxxxxxx"
                            />
                        </div>
                    </div>
                   </div>
                )}

                {/* Transferencia */}
                {seccion === 'transferencia' && (
                <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                        <Landmark className="text-emerald-600" size={20} /> Pago por transferencia
                    </h2>

                    <label className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer select-none transition-all ${aceptaTransferencia ? 'border-emerald-300 bg-emerald-50/60' : 'border-gray-100 bg-gray-50'}`}>
                        <input
                            type="checkbox"
                            className="mt-0.5 w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 border-gray-300 cursor-pointer"
                            checked={aceptaTransferencia}
                            onChange={(e) => toggleTransferencia(e.target.checked)}
                        />
                        <span className="flex flex-col">
                            <span className="font-black text-gray-800 text-sm">Aceptar pagos por transferencia</span>
                            <span className="text-[11px] text-gray-500 font-bold">Tus clientes van a poder elegir transferencia además de Mercado Pago.</span>
                            <span className={`text-[10px] font-black uppercase mt-1 ${aceptaTransferencia ? 'text-green-600' : 'text-gray-400'}`}>{aceptaTransferencia ? 'Activado' : 'Desactivado'}</span>
                        </span>
                    </label>
                    {transfMsg && <p role="alert" className="text-xs font-bold text-red-600 -mt-3">{transfMsg}</p>}

                    {/* Siempre visible, esté activada o no: se lee antes de activarla */}
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex gap-3">
                        <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={18} />
                        <div className="space-y-1">
                            <p className="text-sm font-black text-amber-900">Importante: vas a confirmar cada cobro vos</p>
                            <p className="text-xs text-amber-800 font-medium leading-relaxed">
                                Las transferencias no se acreditan solas en el sistema. Cuando un cliente avise que pagó, vas a tener que revisar tu banco o billetera, comprobar que el dinero llegó (por monto, hora y titular) y recién entonces confirmar el pago. Hasta que lo confirmes, el pedido no avanza ni se factura.
                            </p>
                        </div>
                    </div>

                    <div className={`space-y-4 ${aceptaTransferencia ? '' : 'opacity-70'}`}>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Datos de cobro {aceptaTransferencia ? '' : '(completalos para poder activarla)'}</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">CVU / CBU</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-emerald-600 outline-none font-mono text-sm"
                                    value={config.cvu || ''}
                                    onChange={(e) => setConfig({ ...config, cvu: e.target.value })}
                                    placeholder="22 números"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Alias</label>
                                <input
                                    type="text"
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-emerald-600 outline-none font-mono text-sm"
                                    value={config.alias || ''}
                                    onChange={(e) => setConfig({ ...config, alias: e.target.value })}
                                    placeholder="Ej: mi.local.mp"
                                />
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Titular de la cuenta</label>
                                <input
                                    type="text"
                                    maxLength={100}
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-emerald-600 outline-none font-bold text-sm"
                                    value={config.transferencia_titular || ''}
                                    onChange={(e) => setConfig({ ...config, transferencia_titular: e.target.value })}
                                    placeholder="Como figura en tu banco (lo ve el cliente)"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Plazo para pagar (minutos)</label>
                                <input
                                    type="number"
                                    min="15"
                                    max="240"
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-emerald-600 outline-none font-mono text-sm"
                                    value={config.transferencia_plazo_min ?? 60}
                                    onChange={(e) => setConfig({ ...config, transferencia_plazo_min: e.target.value === '' ? '' : Number(e.target.value) })}
                                />
                                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">Entre 15 y 240. Pasado el plazo sin aviso, el pedido vence.</p>
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Descuento por transferencia (%)</label>
                                <input
                                    type="number"
                                    min="0"
                                    max="50"
                                    step="0.5"
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-emerald-600 outline-none font-mono text-sm"
                                    value={config.transferencia_descuento_pct ?? 0}
                                    onChange={(e) => setConfig({ ...config, transferencia_descuento_pct: e.target.value === '' ? '' : Number(e.target.value) })}
                                />
                                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">Opcional. Se aplica sobre los productos, no sobre el envío.</p>
                            </div>
                            <div className="space-y-2 md:col-span-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Instrucciones para el cliente (opcional)</label>
                                <textarea
                                    rows={2}
                                    maxLength={500}
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-emerald-600 outline-none font-medium text-sm resize-none"
                                    value={config.transferencia_instrucciones || ''}
                                    onChange={(e) => setConfig({ ...config, transferencia_instrucciones: e.target.value })}
                                    placeholder="Ej: Poné tu número de pedido en el concepto."
                                />
                            </div>
                        </div>
                        <p className="text-[11px] text-gray-400 font-bold">Los cambios se guardan con el botón “Guardar Cambios”.</p>
                    </div>
                </div>
                )}

                {/* Envío y Logística */}
                {seccion === 'envio' && (
                <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                        <Truck className="text-purple-600" size={20} /> Envío y Logística
                    </h2>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                            { campo: 'acepta_delivery', activo: aceptaDelivery, titulo: 'Envío a domicilio', texto: 'Hacés entregas en el domicilio del cliente.' },
                            { campo: 'acepta_retiro', activo: aceptaRetiro, titulo: 'Retiro en el local', texto: 'El cliente pasa a buscar su pedido.' }
                        ].map(({ campo, activo, titulo, texto }) => (
                            <label
                                key={campo}
                                className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer select-none transition-all ${activo ? 'border-purple-300 bg-purple-50/60' : 'border-gray-100 bg-gray-50'}`}
                            >
                                <input
                                    type="checkbox"
                                    className="mt-0.5 w-5 h-5 rounded text-purple-600 focus:ring-purple-500 border-gray-300 cursor-pointer"
                                    checked={activo}
                                    onChange={(e) => setMetodoEntrega(campo, e.target.checked)}
                                />
                                <span className="flex flex-col">
                                    <span className="font-black text-gray-800 text-sm">{titulo}</span>
                                    <span className="text-[11px] text-gray-500 font-bold">{texto}</span>
                                    <span className={`text-[10px] font-black uppercase mt-1 ${activo ? 'text-green-600' : 'text-gray-400'}`}>{activo ? 'Activado' : 'Desactivado'}</span>
                                </span>
                            </label>
                        ))}
                    </div>

                    {!aceptaDelivery && (
                        <p className="text-xs font-bold text-gray-500 bg-gray-50 border border-gray-100 rounded-2xl p-4">
                            Tu tienda solo ofrece retiro en el local: no se piden direcciones ni se cobra envío.
                        </p>
                    )}

                    {aceptaDelivery && config.pedidosya_disponible && (
                        <div className="space-y-3">
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">¿Quién hace los envíos?</p>
                            <div role="radiogroup" aria-label="Quién hace los envíos" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {/* Envío propio */}
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={proveedorEnvio === 'propio'}
                                    onClick={() => setConfig({ ...config, envio_proveedor: 'propio' })}
                                    className={`text-left p-5 rounded-2xl border-2 transition-all flex flex-col gap-3 ${proveedorEnvio === 'propio' ? 'border-purple-400 bg-purple-50/70 shadow-sm' : 'border-gray-100 bg-gray-50 hover:border-gray-200'}`}
                                >
                                    <span className="flex items-center justify-between gap-2">
                                        <span className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                                            <Truck size={20} aria-hidden="true" />
                                        </span>
                                        {proveedorEnvio === 'propio' && (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-purple-700">
                                                <Check size={14} aria-hidden="true" /> Activado
                                            </span>
                                        )}
                                    </span>
                                    <span>
                                        <span className="block font-black text-gray-800 text-sm">Envío propio</span>
                                        <span className="block text-[11px] text-gray-500 font-bold">Tus repartidores llevan los pedidos. Vos definís el costo del envío.</span>
                                    </span>
                                </button>

                                {/* PedidosYa */}
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={proveedorEnvio === 'pedidosya'}
                                    onClick={() => setConfig({ ...config, envio_proveedor: 'pedidosya' })}
                                    style={proveedorEnvio === 'pedidosya' ? { backgroundColor: ROJO_PEDIDOSYA, borderColor: ROJO_PEDIDOSYA } : undefined}
                                    className={`text-left p-5 rounded-2xl border-2 transition-all flex flex-col gap-3 ${proveedorEnvio === 'pedidosya' ? 'text-white shadow-lg shadow-rose-200' : 'border-rose-100 bg-white hover:border-rose-300'}`}
                                >
                                    <span className="flex items-center justify-between gap-2">
                                        <span className="h-10 flex items-center">
                                            <LogoPedidosYa alto={22} color={proveedorEnvio === 'pedidosya' ? '#FFFFFF' : ROJO_PEDIDOSYA} />
                                        </span>
                                        <span
                                            className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest ${proveedorEnvio === 'pedidosya' ? 'text-white' : ''}`}
                                            style={proveedorEnvio === 'pedidosya' ? undefined : { color: ROJO_PEDIDOSYA }}
                                        >
                                            {proveedorEnvio === 'pedidosya' ? <><Check size={14} aria-hidden="true" /> Activado</> : 'Activar'}
                                        </span>
                                    </span>
                                    <span>
                                        <span className={`block font-black text-sm ${proveedorEnvio === 'pedidosya' ? 'text-white' : 'text-gray-800'}`}>Envío con PedidosYa</span>
                                        <span className={`block text-[11px] font-bold ${proveedorEnvio === 'pedidosya' ? 'text-white/85' : 'text-gray-500'}`}>Un repartidor de PedidosYa retira en tu local. Se pide solo cuando el pedido se paga.</span>
                                    </span>
                                </button>
                            </div>
                            <p className="text-[11px] text-gray-400 font-bold">Es uno u otro: todos los envíos a domicilio salen por la opción elegida. Los cambios se aplican al tocar “Guardar Cambios”.</p>
                        </div>
                    )}

                    {aceptaDelivery && proveedorEnvio === 'pedidosya' && (
                        <ConfigPedidosYa config={config} setConfig={setConfig} />
                    )}

                    {aceptaDelivery && proveedorEnvio === 'propio' && (<>
                    <div className="bg-purple-50 p-4 rounded-2xl border border-purple-100 space-y-2">
                        <p className="text-[10px] font-bold text-purple-600 uppercase tracking-widest flex items-center gap-1">
                            Opciones de Delivery
                        </p>
                        <p className="text-xs text-purple-700 leading-relaxed font-medium">
                            Si dejas el costo en 0, se mostrará como "Envío Gratis". También podes bonificar el envío superando cierto monto.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Costo Fijo de Envío ($)</label>
                            <input
                                type="number"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-purple-600 outline-none font-mono text-sm"
                                value={config.costo_envio || 0}
                                onChange={(e) => setConfig({...config, costo_envio: Number(e.target.value)})}
                                placeholder="0"
                                min="0"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Envío Gratis Desde ($) (Opcional)</label>
                            <input
                                type="number"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-purple-600 outline-none font-mono text-sm"
                                value={config.envio_gratis_desde || ''}
                                onChange={(e) => setConfig({...config, envio_gratis_desde: e.target.value ? Number(e.target.value) : ''})}
                                placeholder="Ej: 15000"
                                min="0"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Códigos Postales Habilitados (separados por comas)</label>
                            <input
                                type="text"
                                className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-purple-600 outline-none font-mono text-sm"
                                value={config.codigos_postales || ''}
                                onChange={(e) => setConfig({...config, codigos_postales: e.target.value})}
                                placeholder="Ej: 1602, 1603, 1640"
                            />
                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">Dejar vacío para permitir envíos a cualquier código postal.</p>
                        </div>
                    </div>
                    </>)}
                </div>
                )}

                {/* Control de Inventario */}
                {seccion === 'inventario' && (
                <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                        <Database className="text-amber-600" size={20} /> Control de Inventario
                    </h2>
                    
                    <div className="bg-amber-50 p-4 rounded-2xl border border-amber-100 space-y-2">
                        <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest flex items-center gap-1">
                            Control Automático de Insumos
                        </p>
                        <p className="text-xs text-amber-700 leading-relaxed font-medium">
                            Si está activo, al aprobar o entregar pedidos desde el panel de órdenes se descontará automáticamente la cantidad de insumos definida en la receta de cada producto.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <label className="flex items-center gap-3 bg-gray-50 p-4 rounded-2xl cursor-pointer hover:bg-gray-100/70 transition-all border-2 border-gray-100 select-none">
                            <input
                                type="checkbox"
                                className="w-5 h-5 rounded text-gold-600 focus:ring-gold-500 border-gray-300 cursor-pointer"
                                checked={!!config.control_insumos}
                                onChange={(e) => setConfig({...config, control_insumos: e.target.checked})}
                            />
                            <div className="flex flex-col">
                                <span className="font-bold text-gray-800 text-sm">Control de Insumos Activo</span>
                                <span className="text-[10px] text-gray-400 font-bold uppercase">Descontar insumos automáticamente al vender</span>
                            </div>
                        </label>
                         </div>
                </div>
                )}

                {/* AFIP/ARCA Facturación */}
                {seccion === 'facturacion' && (
                <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
                    <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
                        <FileText className="text-purple-600" size={20} /> AFIP / ARCA Facturación Electrónica
                    </h2>
                    
                    <div className="bg-purple-50 p-4 rounded-2xl border border-purple-100 space-y-2">
                        <p className="text-[10px] font-bold text-purple-600 uppercase tracking-widest flex items-center gap-1">
                            Facturación por Delegación
                        </p>
                        <p className="text-xs text-purple-700 leading-relaxed font-medium">
                            Completá tus datos impositivos y autorizá a nuestra plataforma para que facture en tu nombre de manera segura y automática.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {/* Datos impositivos básicos */}
                        <div className="space-y-4">
                            <h3 className="text-sm font-black text-gray-700 uppercase tracking-wider">1. Datos Impositivos</h3>
                            
                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">CUIT del Emisor</label>
                                <input
                                    type="text"
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-purple-600 outline-none font-mono text-sm"
                                    value={config.afip_cuit || ''}
                                    onChange={(e) => setConfig({...config, afip_cuit: e.target.value.replace(/\D/g, '')})}
                                    placeholder="Ej: 20304567891"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Punto de Venta</label>
                                <input
                                    type="number"
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-purple-600 outline-none font-mono text-sm"
                                    value={config.afip_punto_venta || ''}
                                    onChange={(e) => setConfig({...config, afip_punto_venta: e.target.value ? Number(e.target.value) : ''})}
                                    placeholder="Ej: 5"
                                />
                                <p className="text-[10px] text-amber-600 font-bold uppercase tracking-tight leading-normal mt-1">
                                    ⚠️ Importante: Debe estar configurado en AFIP como tipo "Factura Electrónica - Web Services". No usar el mismo de "Comprobantes en Línea".
                                </p>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Condición Frente al IVA</label>
                                <select
                                    className="w-full bg-gray-50 border-2 border-gray-100 p-4 rounded-2xl focus:border-purple-600 outline-none font-bold text-sm"
                                    value={config.afip_condicion_iva || ''}
                                    onChange={(e) => setConfig({...config, afip_condicion_iva: e.target.value})}
                                >
                                    <option value="">Seleccionar condición</option>
                                    <option value="Responsable Inscripto">Responsable Inscripto</option>
                                    <option value="Monotributo">Monotributo</option>
                                    <option value="Exento">Exento</option>
                                </select>
                            </div>

                            <label className={`flex items-center gap-3 bg-gray-50 p-4 rounded-2xl transition-all border-2 border-gray-100 select-none ${config.plan_facturacion_automatica ? 'cursor-pointer hover:bg-gray-100/70' : 'cursor-not-allowed opacity-60'}`}>
                                <input
                                    type="checkbox"
                                    className="w-5 h-5 rounded text-purple-600 focus:ring-purple-500 border-gray-300 cursor-pointer disabled:cursor-not-allowed"
                                    checked={!!config.afip_habilitado}
                                    disabled={!config.plan_facturacion_automatica}
                                    onChange={(e) => setConfig({...config, afip_habilitado: e.target.checked})}
                                />
                                <div className="flex flex-col">
                                    <span className="font-bold text-gray-800 text-sm">Habilitar Facturación Automática</span>
                                    <span className="text-[10px] text-gray-400 font-bold uppercase">
                                        {config.plan_facturacion_automatica ? 'Emitir facturas al aprobar cobros' : 'Disponible solo en el plan Premium'}
                                    </span>
                                </div>
                            </label>
                        </div>

                        {/* Asistente de delegacion */}
                        <div className="space-y-6 border-t md:border-t-0 md:border-l border-gray-100 pt-6 md:pt-0 md:pl-8">
                            <h3 className="text-sm font-black text-gray-700 uppercase tracking-wider">2. Pasos para Autorizar (Delegación)</h3>

                            {config.afip_master_cuit ? (
                                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 space-y-4">
                                    <span className="text-[10px] font-black text-purple-600 uppercase tracking-widest block">CUIT de la plataforma a autorizar:</span>
                                    
                                    <div className="flex items-center justify-between bg-white border border-gray-100 p-3 rounded-xl">
                                        <span className="font-mono font-bold text-gray-800 text-sm tracking-wider">{config.afip_master_cuit}</span>
                                        <button
                                            type="button"
                                            onClick={handleCopyMasterCuit}
                                            className="bg-purple-100 hover:bg-purple-200 text-purple-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                                        >
                                            {copied ? <Check size={14} /> : <Copy size={14} />}
                                            {copied ? 'Copiado' : 'Copiar'}
                                        </button>
                                    </div>

                                    <div className="space-y-2 text-xs text-gray-600">
                                        <p className="font-bold">Guía de delegación en AFIP:</p>
                                        <ol className="list-decimal list-inside space-y-2 text-gray-500 font-medium text-[11px] leading-relaxed">
                                            <li>Ingresá a la web de <a href="https://auth.afip.gob.ar/contribuyente/" target="_blank" rel="noreferrer" className="text-purple-600 font-bold underline">AFIP con Clave Fiscal</a>.</li>
                                            <li>Entrá en <b>"Administrador de Relaciones de Clave Fiscal"</b>.</li>
                                            <li>Hacé clic en <b>"Nueva Relación"</b>.</li>
                                            <li>Elegí <b>"Buscar"</b> {"→"} <b>"AFIP"</b> {"→"} <b>"WebServices"</b> {"→"} <b>"facturacion electronica - wsfe"</b>.</li>
                                            <li>En <b>"Representante"</b>, ingresá el CUIT copiado arriba y hacé clic en <b>"Confirmar"</b>.</li>
                                            <li><b>Punto de Venta:</b> Habilitá en AFIP un Punto de Venta nuevo específico para <i>"Factura Electrónica - Web Services"</i>.</li>
                                        </ol>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-amber-50 p-4 rounded-2xl border border-amber-100 text-xs text-amber-700 font-bold">
                                    ⚠️ No se ha configurado un CUIT maestro en el servidor. El sistema funcionará en modo simulación de pruebas local.
                                </div>
                            )}
                        </div>
                    </div>
                </div>
                )}

            </div>
        </form>
    );
};

export default Settings;
