import { Module } from '@nestjs/common';
import { EditorImagesController } from './editor.controller';

@Module({ controllers: [EditorImagesController] })
export class EditorModule {}
