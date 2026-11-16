import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Loader2,
  Calendar,
  Bot,
  Wrench,
  Sparkles,
  X,
  Columns,
} from 'lucide-react';
import { api } from '../../api/client';
import { PeriodOption, IAArtifact } from '../../types';
import { getDateRange, getTodayDateString, formatDateDisplay } from '../../utils/date';
import { ArtifactRenderer } from './ArtifactRenderer';
import { CanvasModal } from './CanvasModal';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  toolsUsadas?: string[];
  artifacts?: IAArtifact[];
}

interface ChatWidgetProps {
  onClose?: () => void;
  isEmbeddedInCanvas?: boolean;
}

const SUGGESTIONS = [
  'Generame un gráfico del ranking de facturación por hotel',
  'Generame el reporte ejecutivo completo en Excel para descargar',
  '¿Cuántos operarios y turnos necesitamos la próxima semana?',
  'Generame la liquidación de servicios del Hotel King David en Excel',
  'Mostrame un gráfico con la evolución diaria de producción',
  '¿Hay alertas operativas o de calidad detectadas?',
];

const WELCOME =
  'Hola. Soy tu asistente de Business Intelligence conectado al Servidor MCP de TRITÓN. Puedo generar gráficos interactivos en vivo, emitir reportes Excel (.xlsx) descargables, analizar Fichas 360, proyectar dotación de personal y auditar remitos B2B.';

export const ChatWidget: React.FC<ChatWidgetProps> = ({
  onClose,
  isEmbeddedInCanvas = false,
}) => {
  const [period, setPeriod] = useState<PeriodOption>('month');
  const [customFrom, setCustomFrom] = useState<string>(getTodayDateString());
  const [customTo, setCustomTo] = useState<string>(getTodayDateString());
  const [mensajes, setMensajes] = useState<ChatMessage[]>([
    { role: 'assistant', content: WELCOME },
  ]);
  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

  // Estado para el Canvas Modal híbrido
  const [canvasOpen, setCanvasOpen] = useState<boolean>(false);
  const [activeArtifact, setActiveArtifact] = useState<IAArtifact | null>(null);

  // Refs de scroll para evitar que scrollIntoView mueva la ventana principal
  const regularScrollRef = useRef<HTMLDivElement>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);

  // Recolectar todos los artefactos de la conversación
  const allArtifacts = mensajes.flatMap((m) => m.artifacts || []);

  // Scroll suave exclusivo al interior del contenedor de mensajes
  useEffect(() => {
    const scrollToBottom = (el: HTMLDivElement | null) => {
      if (el) {
        el.scrollTo({
          top: el.scrollHeight,
          behavior: 'smooth',
        });
      }
    };
    scrollToBottom(regularScrollRef.current);
    if (canvasOpen) {
      scrollToBottom(canvasScrollRef.current);
    }
  }, [mensajes, loading, canvasOpen]);

  const rango = getDateRange(period, customFrom, customTo);

  const handleOpenCanvas = (art?: IAArtifact) => {
    if (art) {
      setActiveArtifact(art);
    } else if (!activeArtifact && allArtifacts.length > 0) {
      setActiveArtifact(allArtifacts[allArtifacts.length - 1]);
    }
    setCanvasOpen(true);
  };

  const enviar = async (texto?: string) => {
    const pregunta = (texto ?? input).trim();
    if (!pregunta || loading) return;
    setInput('');
    setMensajes((m) => [...m, { role: 'user', content: pregunta }]);
    setLoading(true);

    // Preparar historial multi-turno reciente (últimos 6 turnos)
    const historial = mensajes
      .filter((m) => m.content !== WELCOME)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await api.askIA(
        pregunta,
        { fecha_desde: rango.from, fecha_hasta: rango.to },
        historial
      );

      const newArtifacts = res.artifacts || [];
      if (newArtifacts.length > 0) {
        setActiveArtifact(newArtifacts[newArtifacts.length - 1]);
      }

      setMensajes((m) => [
        ...m,
        {
          role: 'assistant',
          content: res.respuesta,
          toolsUsadas: res.tools_usadas,
          artifacts: newArtifacts,
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'error desconocido';
      setMensajes((m) => [
        ...m,
        { role: 'assistant', content: `No pude responder: ${msg}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const periodLabel = formatDateDisplay(rango.from) + ' → ' + formatDateDisplay(rango.to);

  // Renderizador unificado del panel de chat (reutilizado tanto en sidebar como en canvas)
  const renderChatPanel = (inCanvas: boolean) => (
    <div className="card flex flex-col h-full overflow-hidden min-w-0 p-0">
      {/* Header */}
      <div className="copilot-head px-3.5 sm:px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-2)]">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="tele-icon blue shrink-0">
              <Bot className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-[var(--text)] text-sm flex items-center gap-1.5 flex-wrap">
                Asistente IA
                <span className="status blue !py-0.5 !px-2 !text-[10px] inline-flex items-center gap-1">
                  <Sparkles className="h-2.5 w-2.5" /> {inCanvas ? 'Gemini 3.8 + Canvas' : 'Gemini 3.8'}
                </span>
              </h3>
              <p className="text-[11px] text-[var(--muted)] truncate">
                {inCanvas
                  ? 'Consultas y ejecución de herramientas en vivo'
                  : 'Gráficos interactivos & Descarga de Excel'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!inCanvas && (
              <button
                type="button"
                onClick={() => handleOpenCanvas()}
                className="btn secondary !py-1 !px-2.5 !text-[11px] flex items-center gap-1"
                title="Abrir en espacio de trabajo Canvas dividido"
              >
                <Columns className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Canvas</span>
              </button>
            )}

            {!inCanvas && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="icon-btn"
                aria-label="Cerrar chat"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Período selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-[var(--muted)]" />
          <div className="segmented !p-0.5">
            {(
              [
                { id: 'today', label: 'Hoy' },
                { id: 'last7', label: '7 días' },
                { id: 'month', label: 'Mes' },
                { id: 'custom', label: 'Personalizado' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`!py-0.5 !px-2 !text-[11px] ${period === opt.id ? 'active' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <span className="flex flex-wrap items-center gap-1 mt-1 sm:mt-0 sm:ml-1 w-full sm:w-auto">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2 py-0.5 text-[11px] text-[var(--text)]"
              />
              <span className="text-[var(--muted)]">→</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2 py-0.5 text-[11px] text-[var(--text)]"
              />
            </span>
          )}
        </div>
        <p className="text-[11px] text-[var(--muted)] mt-1.5">Contexto temporal: {periodLabel}</p>
      </div>

      {/* Contenedor de Mensajes con ref de scroll interno */}
      <div
        ref={inCanvas ? canvasScrollRef : regularScrollRef}
        className="flex-1 overflow-y-auto px-3.5 sm:px-4 py-4 space-y-3.5 min-h-[240px] min-w-0 bg-[var(--surface-2)]/45"
      >
        {mensajes.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} min-w-0`}>
            <div
              className={`max-w-[92%] sm:max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed min-w-0 overflow-hidden shadow-sm ${
                m.role === 'user'
                  ? 'bg-triton-aqua text-triton-ink font-semibold rounded-br-sm'
                  : 'bg-[var(--surface)] text-[var(--text)] rounded-bl-sm border border-[var(--border)]'
              }`}
            >
              <div className="whitespace-pre-wrap">{m.content}</div>

              {/* Trazabilidad de Herramientas MCP Invocadas */}
              {m.toolsUsadas && m.toolsUsadas.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-slate-700/60 flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="font-semibold text-cyan-400 flex items-center gap-1">
                    <Wrench className="h-3 w-3" /> MCP:
                  </span>
                  {m.toolsUsadas.map((tool) => (
                    <span
                      key={tool}
                      className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-cyan-300 font-mono text-[9px] shadow-inner"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              )}

              {/* Artefactos Visuales y Descargas Inline */}
              {m.artifacts && m.artifacts.length > 0 && (
                <div className="mt-3 space-y-2.5 min-w-0">
                  {m.artifacts.map((art) => (
                    <ArtifactRenderer
                      key={art.id}
                      artifact={art}
                      isExpanded={false}
                      onOpenCanvas={inCanvas ? (selected) => setActiveArtifact(selected) : handleOpenCanvas}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-800 text-slate-300 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs border border-slate-700 flex items-center gap-2 shadow-md">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-triton-aqua" />
              <span>Ejecutando herramientas MCP y generando análisis interactivo…</span>
            </div>
          </div>
        )}
      </div>

      {/* Sugerencias Rápidas */}
      {mensajes.length <= 1 && (
        <div className="quick-prompts px-3.5 sm:px-4 py-2 border-t border-[var(--border)] bg-[var(--surface)]">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => enviar(s)}
              disabled={loading}
              className="text-left disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="p-3 border-t border-[var(--border)] bg-[var(--surface-2)]">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && enviar()}
            placeholder="Pedí un gráfico, reporte Excel, proyecciones o Ficha 360…"
            disabled={loading}
            className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--aqua)] disabled:opacity-50"
          />
          <button
            type="button"
            onClick={() => enviar()}
            disabled={loading || !input.trim()}
            className="btn primary !p-2.5 shrink-0 disabled:opacity-40"
            title="Enviar consulta"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {renderChatPanel(isEmbeddedInCanvas)}

      {/* Modal Híbrido Canvas con Estado Compartido Unificado */}
      {!isEmbeddedInCanvas && (
        <CanvasModal
          isOpen={canvasOpen}
          onClose={() => setCanvasOpen(false)}
          activeArtifact={activeArtifact}
          allArtifacts={allArtifacts}
          onSelectArtifact={(art) => setActiveArtifact(art)}
          chatChildren={renderChatPanel(true)}
          onSendMessage={(prompt) => enviar(prompt)}
          loading={loading}
        />
      )}
    </>
  );
};
