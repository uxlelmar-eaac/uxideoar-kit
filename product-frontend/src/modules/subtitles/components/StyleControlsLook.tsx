'use client';

import { BOX_MODES, TEXT_CASES, type SubtitleStyle } from '@/shared/subtitle-style';
import type { SubtitleFontsView } from '../api/subtitles.api';
import { setStyleField, type StyleGroup } from '../lib/styleEdit';
import { BOX_LABEL, CASE_LABEL, WEIGHT_OPTIONS } from '../lib/subtitleLabels';
import { Choice, Color, FontPicker, Group, Opacity, Slider, Toggle } from './StyleFields';

export interface StyleControlsProps {
  style: SubtitleStyle;
  fonts: SubtitleFontsView | undefined;
  onChange: (style: SubtitleStyle) => void;
}

/** Typed setter for one group of the style. */
export const groupSetter =
  (style: SubtitleStyle, onChange: (style: SubtitleStyle) => void) =>
  <G extends StyleGroup>(group: G) =>
  <K extends keyof SubtitleStyle[G]>(key: K) =>
  (value: SubtitleStyle[G][K]) =>
    onChange(setStyleField(style, group, key, value));

const weights = WEIGHT_OPTIONS.map(value => ({ value, label: String(value) }));

/** Letter, fill, outline, shadow and box. */
export function StyleControlsLook({ style, fonts, onChange }: StyleControlsProps) {
  const set = groupSetter(style, onChange);
  const text = set('text');
  const fill = set('fill');
  const outline = set('outline');
  const shadow = set('shadow');
  const box = set('box');
  return (
    <>
      <Group title="Letra" open>
        <FontPicker
          label="Fuente"
          value={style.text.font}
          fonts={fonts}
          onChange={font => font && text('font')(font)}
        />
        <Choice
          label="Grosor"
          value={style.text.weight}
          options={weights}
          onChange={text('weight')}
        />
        <Slider
          label="Tamaño"
          value={style.text.sizeScale}
          min={0.3}
          max={3}
          step={0.05}
          unit="×"
          onChange={text('sizeScale')}
        />
        <Choice
          label="Mayúsculas"
          value={style.text.textCase}
          options={TEXT_CASES.map(value => ({ value, label: CASE_LABEL[value] }))}
          onChange={text('textCase')}
        />
        <Slider
          label="Espacio entre letras"
          value={style.text.letterSpacing}
          min={-0.2}
          max={1}
          step={0.01}
          onChange={text('letterSpacing')}
        />
        <Slider
          label="Interlineado"
          value={style.text.lineSpacing}
          min={0.8}
          max={2.5}
          step={0.05}
          onChange={text('lineSpacing')}
        />
        <Slider
          label="Ancho"
          value={style.text.scaleX}
          min={50}
          max={200}
          unit=" %"
          onChange={text('scaleX')}
        />
        <Slider
          label="Alto"
          value={style.text.scaleY}
          min={50}
          max={200}
          unit=" %"
          onChange={text('scaleY')}
        />
        <Slider
          label="Giro"
          value={style.text.rotation}
          min={-45}
          max={45}
          unit="°"
          onChange={text('rotation')}
        />
        <Toggle label="Cursiva" checked={style.text.italic} onChange={text('italic')} />
        <Toggle label="Subrayado" checked={style.text.underline} onChange={text('underline')} />
        <Toggle label="Tachado" checked={style.text.strike} onChange={text('strike')} />
      </Group>
      <Group title="Relleno y borde">
        <Color label="Color del texto" value={style.fill.color} onChange={fill('color')} />
        <Opacity label="Opacidad del texto" value={style.fill.opacity} onChange={fill('opacity')} />
        <Color label="Color del borde" value={style.outline.color} onChange={outline('color')} />
        <Slider
          label="Grosor del borde"
          value={style.outline.width}
          min={0}
          max={0.5}
          step={0.01}
          onChange={outline('width')}
        />
        <Opacity
          label="Opacidad del borde"
          value={style.outline.opacity}
          onChange={outline('opacity')}
        />
        <Slider
          label="Suavizado del borde"
          value={style.outline.blur}
          min={0}
          max={10}
          step={0.5}
          onChange={outline('blur')}
        />
      </Group>
      <Group title="Sombra">
        <Color label="Color" value={style.shadow.color} onChange={shadow('color')} />
        <Opacity label="Opacidad" value={style.shadow.opacity} onChange={shadow('opacity')} />
        <Slider
          label="Desplazamiento X"
          value={style.shadow.offsetX}
          min={-0.5}
          max={0.5}
          step={0.01}
          onChange={shadow('offsetX')}
        />
        <Slider
          label="Desplazamiento Y"
          value={style.shadow.offsetY}
          min={-0.5}
          max={0.5}
          step={0.01}
          onChange={shadow('offsetY')}
        />
        <Slider
          label="Desenfoque"
          value={style.shadow.blur}
          min={0}
          max={10}
          step={0.5}
          onChange={shadow('blur')}
        />
      </Group>
      <Group title="Caja de fondo">
        <Choice
          label="Caja"
          value={style.box.mode}
          options={BOX_MODES.map(value => ({ value, label: BOX_LABEL[value] }))}
          onChange={box('mode')}
        />
        <Color label="Color" value={style.box.color} onChange={box('color')} />
        <Opacity label="Opacidad" value={style.box.opacity} onChange={box('opacity')} />
        <Slider
          label="Margen horizontal"
          value={style.box.paddingX}
          min={0}
          max={1.5}
          step={0.01}
          onChange={box('paddingX')}
        />
        <Slider
          label="Margen vertical"
          value={style.box.paddingY}
          min={0}
          max={1.5}
          step={0.01}
          onChange={box('paddingY')}
        />
        <Slider
          label="Esquinas redondeadas"
          value={style.box.radius}
          min={0}
          max={1}
          step={0.05}
          onChange={box('radius')}
        />
      </Group>
    </>
  );
}
