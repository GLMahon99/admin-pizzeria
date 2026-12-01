import { useEffect, useState } from 'react';
import { CalendarHeart, Plus, Pencil, Trash2, Save, X, Sparkles, Loader2 } from 'lucide-react';
import api from '../api/axiosConfig';
import { toast, confirmar } from '../utils/feedback';
import { CintaTemporada, EfectoTemporada } from './Temporada';
import { TEMATICAS, tematicaDe } from '../utils/temporadas';

// Argentina no tiene horario de verano: UTC-3 todo el año
const aInputAR = (iso) => (iso ? new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 16) : '');
const textoAR = (iso) => new Date(iso).toLocaleString('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires'
});

const estadoDe = (f) => {
    const ahora = Date.now();
    if (!f.activa) return { texto: 'Desactivada', clase: 'bg-slate-800 text-slate-400' };
    if (new Date(f.hasta).getTime() <= ahora) return { texto: 'Terminada', clase: 'bg-slate-800 text-slate-400' };
    if (new Date(f.desde).getTime() <= ahora) return { texto: 'Activa ahora', clase: 'bg-green-500/15 text-green-400' };
    return { texto: 'Programada', clase: 'bg-blue-500/15 text-blue-300' };
};

const VACIA = { nombre: '', tematica: 'navidad', mensaje: '', desde: '', hasta: '', activa: true };
const input = 'w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-gold-500';
const label = 'block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5';

/**
 * Fechas especiales: decoraciones de temporada que se activan solas en todas las tiendas
 * (cada local puede apagarlas desde su Configuración).
 */
const SuperAdminFechasEspeciales = () => {
    const [fechas, setFechas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');
    const [form, setForm] = useState(null); // null = cerrado; { ...datos, id? }
    const [guardando, setGuardando] = useState(false);
    const [efectoKey, setEfectoKey] = useState(0);

    const cargar = async () => {
        try {
            const { data } = await api.get('/superadmin/fechas-especiales');
            setFechas(data.fechas || []);
            setError('');
        } catch (err) {
            setError(err.response?.data?.message || 'No se pudieron cargar las fechas especiales.');
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => { cargar(); }, []);

    const abrir = (f = null) => {
        setForm(f
            ? { id: f.id, nombre: f.nombre, tematica: f.tematica, mensaje: f.mensaje, desde: aInputAR(f.desde), hasta: aInputAR(f.hasta), activa: !!f.activa }
            : { ...VACIA });
        setEfectoKey(k => k + 1);
    };
    const set = (campo, valor) => setForm(prev => ({ ...prev, [campo]: valor }));

    const guardar = async () => {
        try {
            setGuardando(true);
            const { id, ...datos } = form;
            if (id) await api.put(`/superadmin/fechas-especiales/${id}`, datos);
            else await api.post('/superadmin/fechas-especiales', datos);
            toast.success(id ? 'Fecha actualizada.' : 'Fecha creada.');
            setForm(null);
            cargar();
        } catch (err) {
            toast.error(err.response?.data?.message || 'No se pudo guardar la fecha.');
        } finally {
            setGuardando(false);
        }
    };

    const borrar = async (f) => {
        if (!(await confirmar(`¿Eliminar "${f.nombre}"? Si está activa, las tiendas dejan de mostrarla.`, { peligro: true, textoConfirmar: 'Eliminar' }))) return;
        try {
            await api.delete(`/superadmin/fechas-especiales/${f.id}`);
            cargar();
        } catch (err) {
            toast.error(err.response?.data?.message || 'No se pudo eliminar.');
        }
    };

    return (
        <div className="bg-slate-900/90 rounded-3xl border border-slate-800 shadow-xl overflow-hidden">
            <div className="p-6 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <CalendarHeart className="text-gold-500 w-5 h-5" /> Fechas especiales
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                        Decoran todas las tiendas en las fechas que elijas: una cinta con tu mensaje y un efecto breve al entrar. Cada local puede desactivarlas.
                    </p>
                </div>
                {!form && (
                    <button type="button" onClick={() => abrir()} className="shrink-0 inline-flex items-center gap-2 bg-gold-500 hover:bg-gold-600 text-slate-950 px-4 py-2.5 rounded-xl text-sm font-black">
                        <Plus size={16} /> Nueva fecha
                    </button>
                )}
            </div>

            {form && (
                <div className="p-6 border-b border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className={label} htmlFor="fe-nombre">Nombre</label>
                                <input id="fe-nombre" className={input} maxLength={80} value={form.nombre} onChange={e => set('nombre', e.target.value)} placeholder="Navidad 2026" />
                            </div>
                            <div>
                                <label className={label} htmlFor="fe-tematica">Temática</label>
                                <select id="fe-tematica" className={input} value={form.tematica} onChange={e => { set('tematica', e.target.value); setEfectoKey(k => k + 1); }}>
                                    {Object.entries(TEMATICAS).map(([clave, t]) => <option key={clave} value={clave}>{t.emoji} {t.nombre}</option>)}
                                </select>
                            </div>
                        </div>
                        <div>
                            <label className={label} htmlFor="fe-mensaje">Mensaje ({form.mensaje.length}/140)</label>
                            <input id="fe-mensaje" className={input} maxLength={140} value={form.mensaje} onChange={e => set('mensaje', e.target.value)} placeholder="¡Felices fiestas! Hacé tu pedido para Nochebuena" />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className={label} htmlFor="fe-desde">Desde (hora Argentina)</label>
                                <input id="fe-desde" type="datetime-local" className={input} value={form.desde} onChange={e => set('desde', e.target.value)} />
                            </div>
                            <div>
                                <label className={label} htmlFor="fe-hasta">Hasta (hora Argentina)</label>
                                <input id="fe-hasta" type="datetime-local" className={input} value={form.hasta} onChange={e => set('hasta', e.target.value)} />
                            </div>
                        </div>
                        <label className="flex items-center gap-3 text-sm text-slate-200 font-bold cursor-pointer select-none">
                            <input type="checkbox" className="w-5 h-5 rounded" checked={form.activa} onChange={e => set('activa', e.target.checked)} />
                            Activada (se muestra sola entre esas fechas)
                        </label>
                        <div className="flex flex-wrap gap-2 pt-2">
                            <button type="button" disabled={guardando} onClick={guardar} className="inline-flex items-center gap-2 bg-gold-500 hover:bg-gold-600 text-slate-950 px-4 py-2.5 rounded-xl text-sm font-black disabled:opacity-60">
                                {guardando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Guardar
                            </button>
                            <button type="button" onClick={() => setForm(null)} className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2.5 rounded-xl text-sm font-bold">
                                <X size={16} /> Cancelar
                            </button>
                        </div>
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <span className={label}>Vista previa en una tienda</span>
                            <button type="button" onClick={() => setEfectoKey(k => k + 1)} className="inline-flex items-center gap-1.5 text-[11px] font-black text-gold-400 hover:text-gold-300">
                                <Sparkles size={14} /> Ver efecto de entrada
                            </button>
                        </div>
                        <div className="relative overflow-hidden rounded-2xl bg-[#faf7f2] border border-slate-700 h-64">
                            <div className="h-12 bg-white border-b border-stone-200 flex items-center px-4 gap-3">
                                <span className="w-7 h-7 rounded-full bg-orange-500" />
                                <span className="font-black text-stone-800 text-sm">Tu Pizzería</span>
                            </div>
                            <div className="p-4 space-y-3">
                                <CintaTemporada tematica={form.tematica} mensaje={form.mensaje || 'Tu mensaje va a aparecer acá'} onCerrar={() => {}} />
                                <div className="grid grid-cols-3 gap-2">
                                    {[0, 1, 2].map(i => <div key={i} className="h-24 rounded-xl bg-white border border-stone-200" />)}
                                </div>
                            </div>
                            <EfectoTemporada key={efectoKey} tematica={form.tematica} contenido />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-2">
                            La cinta se ve mientras dure la fecha. El efecto ({tematicaDe(form.tematica).efecto}) dura unos segundos, una vez por visita.
                        </p>
                    </div>
                </div>
            )}

            <div className="p-6">
                {cargando ? (
                    <p className="text-sm text-slate-400">Cargando…</p>
                ) : error ? (
                    <p className="text-sm text-amber-400 font-bold">{error}</p>
                ) : fechas.length === 0 ? (
                    <p className="text-sm text-slate-400">Todavía no cargaste fechas especiales.</p>
                ) : (
                    <ul className="divide-y divide-slate-800">
                        {fechas.map(f => {
                            const t = tematicaDe(f.tematica);
                            const estado = estadoDe(f);
                            return (
                                <li key={f.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                                    <div className="min-w-0">
                                        <p className="text-white font-bold flex flex-wrap items-center gap-2">
                                            <span aria-hidden="true">{t.emoji}</span> {f.nombre}
                                            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${estado.clase}`}>{estado.texto}</span>
                                        </p>
                                        <p className="text-xs text-slate-400 truncate">“{f.mensaje}”</p>
                                        <p className="text-[11px] text-slate-500">{textoAR(f.desde)} → {textoAR(f.hasta)}</p>
                                    </div>
                                    <div className="flex gap-2 shrink-0">
                                        <button type="button" onClick={() => abrir(f)} className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-xl text-xs font-bold">
                                            <Pencil size={14} /> Editar
                                        </button>
                                        <button type="button" onClick={() => borrar(f)} aria-label={`Eliminar ${f.nombre}`} className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-red-900/60 text-red-300 px-3 py-2 rounded-xl text-xs font-bold">
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
};

export default SuperAdminFechasEspeciales;
