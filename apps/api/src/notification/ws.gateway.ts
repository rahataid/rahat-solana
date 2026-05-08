import { WebSocketGateway, WebSocketServer, OnGatewayInit } from '@nestjs/websockets'
import { Server } from 'socket.io'
import { Logger } from '@nestjs/common'

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: 'events',
})
export class WsGateway implements OnGatewayInit {
  @WebSocketServer()
  server: Server

  private readonly logger = new Logger(WsGateway.name)

  afterInit() {
    this.logger.log('WebSocket gateway initialized')
  }

  broadcast(event: string, data: any) {
    if (this.server) {
      this.server.emit(event, data)
    }
  }
}
