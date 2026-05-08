import { NestFactory } from '@nestjs/core'
import { Logger, ValidationPipe } from '@nestjs/common'
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger'
import { AppModule } from './app.module'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)

  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  })

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  )

  const config = new DocumentBuilder()
    .setTitle('Rahat API')
    .setDescription('Anticipatory Action Voucher Assistance Platform')
    .setVersion('1.0')
    .addBearerAuth()
    .build()
  const document = SwaggerModule.createDocument(app, config)
  SwaggerModule.setup('api/docs', app, document)

  const port = process.env.PORT || 3001
  await app.listen(port)
  console.log(`🚀 Rahat API running on http://localhost:${port}`)
  console.log(`📖 Swagger docs: http://localhost:${port}/api/docs`)
  Logger.log(`Rahat API running on http://localhost:${port}`, 'Bootstrap')
  Logger.log(`Swagger docs: http://localhost:${port}/api/docs`, 'Bootstrap')
}
bootstrap()
