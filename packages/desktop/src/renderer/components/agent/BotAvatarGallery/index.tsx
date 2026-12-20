/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 *
 * Bot Avatars are rendered by the MIT-licensed `bot-avatars` package.
 */

import { BotAvatar, botAvatarTypes, type BotAvatarState, type BotAvatarType } from 'bot-avatars';
import { Button } from '@arco-design/web-react';
import { Check } from '@icon-park/react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createBotAvatarValue, parseBotAvatarValue } from '@/renderer/utils/model/assistantAvatar';
import styles from './BotAvatarGallery.module.css';

const SHAPE_LABEL_KEYS: Record<BotAvatarType, string> = {
  clover: 'settings.botAvatarShapeClover',
  flower: 'settings.botAvatarShapeFlower',
  triangle: 'settings.botAvatarShapeTriangle',
  square: 'settings.botAvatarShapeSquare',
  blob: 'settings.botAvatarShapeBlob',
  ghost: 'settings.botAvatarShapeGhost',
  circle: 'settings.botAvatarShapeCircle',
  drop: 'settings.botAvatarShapeDrop',
  star: 'settings.botAvatarShapeStar',
  droid: 'settings.botAvatarShapeDroid',
  mech: 'settings.botAvatarShapeMech',
  alien: 'settings.botAvatarShapeAlien',
  hexagon: 'settings.botAvatarShapeHexagon',
  cat: 'settings.botAvatarShapeCat',
  cloud: 'settings.botAvatarShapeCloud',
  pill: 'settings.botAvatarShapePill',
  pebble: 'settings.botAvatarShapePebble',
  puddle: 'settings.botAvatarShapePuddle',
};

export const BotAvatarVisual: React.FC<{
  type: BotAvatarType;
  size?: number;
  state?: BotAvatarState;
  paused?: boolean;
  className?: string;
}> = ({ type, size = 32, state = 'default', paused = false, className }) => {
  return (
    <BotAvatar
      type={type}
      state={state}
      face='mouth'
      shading='fabric'
      theme='light'
      size={size}
      paused={paused}
      interactive={false}
      className={className}
    />
  );
};

type BotAvatarGalleryProps = {
  value?: string;
  onSelect: (avatar: string) => void;
};

const BotAvatarGallery: React.FC<BotAvatarGalleryProps> = ({ value, onSelect }) => {
  const { t } = useTranslation();
  const [activeType, setActiveType] = useState<BotAvatarType | null>(null);
  const selectedType = parseBotAvatarValue(value);

  return (
    <div className={styles.gallery}>
      <div className={styles.intro}>
        <div className={styles.title}>{t('settings.assistantAvatarBotTitle', { defaultValue: 'Bot Avatars' })}</div>
        <div className={styles.description}>
          {t('settings.assistantAvatarBotDescription', {
            defaultValue: 'Choose a character. Hover to wake it up.',
          })}
        </div>
      </div>
      <div className={styles.grid}>
        {botAvatarTypes.map((type) => {
          const label = t(SHAPE_LABEL_KEYS[type], {
            defaultValue: type.charAt(0).toUpperCase() + type.slice(1),
          });
          const isActive = activeType === type;
          const isSelected = selectedType === type;

          return (
            <Button
              key={type}
              type='text'
              className={`${styles.item} ${isSelected ? styles.itemSelected : ''}`}
              aria-label={label}
              aria-pressed={isSelected}
              onMouseEnter={() => setActiveType(type)}
              onMouseLeave={() => setActiveType((current) => (current === type ? null : current))}
              onFocus={() => setActiveType(type)}
              onBlur={() => setActiveType((current) => (current === type ? null : current))}
              onClick={() => onSelect(createBotAvatarValue(type))}
            >
              <span className={styles.stage}>
                <BotAvatarVisual
                  key={`${type}-${isActive || isSelected ? 'active' : 'paused'}`}
                  type={type}
                  size={68}
                  paused={!isActive && !isSelected}
                />
                {isSelected ? <Check className={styles.check} size={14} theme='outline' /> : null}
              </span>
              <span className={styles.label}>{label}</span>
            </Button>
          );
        })}
      </div>
    </div>
  );
};

export default BotAvatarGallery;
