'use client';

import {
  ACTIVE_MODES,
  ANCHORS,
  CHUNKING_MODES,
  MOTION_TYPES,
  MOTION_UNITS,
  TEXT_ALIGNS,
} from '@/shared/subtitle-style';
import {
  ACTIVE_LABEL,
  ALIGN_LABEL,
  ANCHOR_LABEL,
  CHUNKING_LABEL,
  MOTION_LABEL,
  UNIT_LABEL,
  WEIGHT_OPTIONS,
} from '../lib/subtitleLabels';
import { groupSetter, type StyleControlsProps } from './StyleControlsLook';
import { Choice, Color, FontPicker, Group, Slider, Toggle } from './StyleFields';

const motions = MOTION_TYPES.map(value => ({ value, label: MOTION_LABEL[value] }));

/** Position, chunking, animations, active word, key words and burning. */
export function StyleControlsMotion({ style, fonts, onChange }: StyleControlsProps) {
  const set = groupSetter(style, onChange);
  const position = set('position');
  const chunking = set('chunking');
  const enter = set('enter');
  const exit = set('exit');
  const active = set('active');
  const emphasis = set('emphasis');
  return (
    <>
      <Group title="Posición">
        <Choice
          label="Lugar"
          value={style.position.anchor}
          options={ANCHORS.map(value => ({ value, label: ANCHOR_LABEL[value] }))}
          onChange={position('anchor')}
        />
        <Choice
          label="Alineación"
          value={style.position.align}
          options={TEXT_ALIGNS.map(value => ({ value, label: ALIGN_LABEL[value] }))}
          onChange={position('align')}
        />
        <Slider
          label="Mover en X"
          value={style.position.offsetX}
          min={-45}
          max={45}
          unit=" %"
          onChange={position('offsetX')}
        />
        <Slider
          label="Mover en Y"
          value={style.position.offsetY}
          min={-45}
          max={45}
          unit=" %"
          onChange={position('offsetY')}
        />
        <Slider
          label="Ancho máximo"
          value={style.position.maxWidth}
          min={20}
          max={100}
          unit=" %"
          onChange={position('maxWidth')}
        />
      </Group>
      <Group title="Cómo se cortan">
        <Choice
          label="Bloques"
          value={style.chunking.mode}
          options={CHUNKING_MODES.map(value => ({ value, label: CHUNKING_LABEL[value] }))}
          onChange={chunking('mode')}
        />
        {style.chunking.mode === 'count' && (
          <Slider
            label="Palabras por bloque"
            value={style.chunking.count}
            min={1}
            max={12}
            onChange={chunking('count')}
          />
        )}
        <Slider
          label="Líneas como máximo"
          value={style.chunking.maxLines}
          min={1}
          max={3}
          onChange={chunking('maxLines')}
        />
        <Toggle
          label="Cortar en las pausas"
          checked={style.chunking.breakOnPause}
          onChange={chunking('breakOnPause')}
        />
        <Slider
          label="Pausa que corta"
          value={style.chunking.pauseMs}
          min={100}
          max={3000}
          step={50}
          unit=" ms"
          onChange={chunking('pauseMs')}
        />
        <Slider
          label="Duración mínima"
          value={style.chunking.minDurationMs}
          min={0}
          max={3000}
          step={50}
          unit=" ms"
          onChange={chunking('minDurationMs')}
        />
      </Group>
      <Group title="Animación">
        <Choice
          label="Entrada"
          value={style.enter.type}
          options={motions}
          onChange={enter('type')}
        />
        <Choice
          label="Anima por"
          value={style.enter.unit}
          options={MOTION_UNITS.map(value => ({ value, label: UNIT_LABEL[value] }))}
          onChange={enter('unit')}
        />
        <Slider
          label="Duración de entrada"
          value={style.enter.durationMs}
          min={0}
          max={3000}
          step={25}
          unit=" ms"
          onChange={enter('durationMs')}
        />
        <Slider
          label="Retraso entre unidades"
          value={style.enter.staggerMs}
          min={0}
          max={1000}
          step={10}
          unit=" ms"
          onChange={enter('staggerMs')}
        />
        <Choice label="Salida" value={style.exit.type} options={motions} onChange={exit('type')} />
        <Slider
          label="Duración de salida"
          value={style.exit.durationMs}
          min={0}
          max={3000}
          step={25}
          unit=" ms"
          onChange={exit('durationMs')}
        />
      </Group>
      <Group title="Palabra activa">
        <Choice
          label="Resaltado"
          value={style.active.mode}
          options={ACTIVE_MODES.map(value => ({ value, label: ACTIVE_LABEL[value] }))}
          onChange={active('mode')}
        />
        <Color label="Color" value={style.active.color} onChange={active('color')} />
        <Slider
          label="Tamaño"
          value={style.active.scale}
          min={1}
          max={1.8}
          step={0.05}
          unit="×"
          onChange={active('scale')}
        />
        <Color
          label="Color de la píldora"
          value={style.active.boxColor}
          onChange={active('boxColor')}
        />
        <Slider
          label="Redondeo de la píldora"
          value={style.active.boxRadius}
          min={0}
          max={1}
          step={0.05}
          onChange={active('boxRadius')}
        />
        <Slider
          label="Transición"
          value={style.active.transitionMs}
          min={0}
          max={1000}
          step={10}
          unit=" ms"
          onChange={active('transitionMs')}
        />
      </Group>
      <Group title="Palabras clave">
        <Toggle
          label="Resaltar palabras clave"
          checked={style.emphasis.enabled}
          onChange={emphasis('enabled')}
        />
        <Color label="Color" value={style.emphasis.color} onChange={emphasis('color')} />
        <Slider
          label="Tamaño"
          value={style.emphasis.scale}
          min={1}
          max={1.8}
          step={0.05}
          unit="×"
          onChange={emphasis('scale')}
        />
        <Choice
          label="Grosor"
          value={style.emphasis.weight}
          options={WEIGHT_OPTIONS.map(value => ({ value, label: String(value) }))}
          onChange={emphasis('weight')}
        />
        <FontPicker
          label="Fuente"
          value={style.emphasis.font}
          fonts={fonts}
          allowNone
          onChange={emphasis('font')}
        />
        <Slider
          label="Máximo por subtítulo"
          value={style.emphasis.maxPerCue}
          min={1}
          max={6}
          onChange={emphasis('maxPerCue')}
        />
      </Group>
      <Group title="Entrega">
        <Toggle
          label="Quemar en el video (apagado: solo el .srt)"
          checked={style.burn}
          onChange={burn => onChange({ ...style, burn })}
        />
      </Group>
    </>
  );
}
