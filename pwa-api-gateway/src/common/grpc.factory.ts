import { ClientProviderOptions, Transport } from '@nestjs/microservices'
import { join } from 'path'

const PROTOS_DIR = join(process.env.PROTO_DIR || process.cwd(), 'protos')

export const authClient: ClientProviderOptions = {
  name: 'AUTH_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'auth.v1',
    protoPath: join(PROTOS_DIR, 'auth.proto'),
    url: process.env.AUTH_SERVICE_GRPC_URL || 'localhost:50051',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const eventHandlerClient: ClientProviderOptions = {
  name: 'EVENT_HANDLER_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'event_handler.v1',
    protoPath: join(PROTOS_DIR, 'event_handler.proto'),
    url: process.env.EVENT_HANDLER_GRPC_URL || 'localhost:50053',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const appsManager: ClientProviderOptions = {
  name: 'APPS_MANAGER_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'pwa_apps_manager.v1',
    protoPath: join(PROTOS_DIR, 'pwa-manager', 'pwa_apps_manager.proto'),
    url: process.env.PWA_MANAGER_GRPC_URL || 'localhost:50055',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const pixelTokenManager: ClientProviderOptions = {
  name: 'PIXEL_TOKEN_MANAGER_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'pixel_token.v1',
    protoPath: join(PROTOS_DIR, 'pwa-manager', 'pixel_token_manager.proto'),
    url: process.env.PWA_MANAGER_GRPC_URL || 'localhost:50055',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const orgClient: ClientProviderOptions = {
  name: 'ORG_SERVICE_GRPC',
  transport: Transport.GRPC,
  options: {
    package: [
      'org.organization',
      'org.team',
      'org.member',
      'org.role',
      'org.invite',
      'org.common',
    ],
    protoPath: [
      join(PROTOS_DIR, 'org/organization.proto'),
      join(PROTOS_DIR, 'org/team.proto'),
      join(PROTOS_DIR, 'org/member.proto'),
      join(PROTOS_DIR, 'org/role.proto'),
      join(PROTOS_DIR, 'org/invite.proto'),
      join(PROTOS_DIR, 'org/common.proto'),
    ],
    url: process.env.PWA_ORG_SERVICE_GRPC_URL || '0.0.0.0:50056',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const domainManager: ClientProviderOptions = {
  name: 'DOMAIN_MANAGER_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'domain_manager.v1',
    protoPath: join(PROTOS_DIR, 'domain_manager.proto'),
    url: process.env.PWA_DOMAIN_MANAGER_GRPC_URL || 'localhost:50057',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const cloakClient: ClientProviderOptions = {
  name: 'CLOAK_SERVICE_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'cloak.v1',
    protoPath: join(PROTOS_DIR, 'cloak.proto'),
    url: process.env.CLOAK_SERVICE_GRPC_URL || 'localhost:50058',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

// Simple geo cloak configs live in the cloak-service (cloak_config.v1), served
// on the same gRPC url as the cloak engine.
export const cloakConfigClient: ClientProviderOptions = {
  name: 'CLOAK_CONFIG_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'cloak_config.v1',
    protoPath: join(PROTOS_DIR, 'cloak_config.proto'),
    url: process.env.CLOAK_SERVICE_GRPC_URL || 'localhost:50058',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const telegramClient: ClientProviderOptions = {
  name: 'TELEGRAM_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'telegram.v1',
    protoPath: join(PROTOS_DIR, 'telegram.proto'),
    url: process.env.TELEGRAM_SERVICE_GRPC_URL || 'localhost:50060',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const pushClient: ClientProviderOptions = {
  name: 'PUSH_SERVICE',
  transport: Transport.GRPC,
  options: {
    package: 'push.v1',
    protoPath: join(PROTOS_DIR, 'push.proto'),
    url: process.env.PUSH_SERVICE_GRPC_URL || 'localhost:50054',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const analyticsClient: ClientProviderOptions = {
  name: 'ANALYTICS_SERVICE_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'analytics.v1',
    protoPath: join(PROTOS_DIR, 'analytics.proto'),
    url: process.env.ANALYTICS_SERVICE_GRPC_URL || 'localhost:50059',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const billingClient: ClientProviderOptions = {
  name: 'BILLING_SERVICE_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'billing.v1',
    protoPath: join(PROTOS_DIR, 'billing.proto'),
    url: process.env.BILLING_SERVICE_GRPC_URL || 'localhost:50061',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const assetsClient: ClientProviderOptions = {
  name: 'ASSETS_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'assets.v1',
    protoPath: join(PROTOS_DIR, 'assets.proto'),
    url: process.env.ASSETS_SERVICE_GRPC_URL || 'localhost:50062',
    // Image uploads ride the gRPC `bytes` field — raise the 4MB default.
    maxSendMessageLength: 16 * 1024 * 1024,
    maxReceiveMessageLength: 16 * 1024 * 1024,
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const pwaTemplatesManager: ClientProviderOptions = {
  name: 'PWA_TEMPLATES_MANAGER_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'pwa_templates.v1',
    protoPath: join(PROTOS_DIR, 'pwa-manager', 'pwa_templates.proto'),
    url: process.env.PWA_MANAGER_GRPC_URL || 'localhost:50055',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

export const pwaSplitManager: ClientProviderOptions = {
  name: 'PWA_SPLIT_MANAGER_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'pwa_split.v1',
    protoPath: join(PROTOS_DIR, 'pwa-manager', 'pwa_split.proto'),
    url: process.env.PWA_MANAGER_GRPC_URL || 'localhost:50055',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}

// Push splits live in the push-service (they bind scenario sets), so this
// client targets PUSH_SERVICE_GRPC_URL with the pwa_push_split.v1 package.
export const pwaPushSplitManager: ClientProviderOptions = {
  name: 'PWA_PUSH_SPLIT_GRPC',
  transport: Transport.GRPC,
  options: {
    package: 'pwa_push_split.v1',
    protoPath: join(PROTOS_DIR, 'pwa-manager', 'pwa_push_split.proto'),
    url: process.env.PUSH_SERVICE_GRPC_URL || 'localhost:50054',
    loader: {
      includeDirs: [PROTOS_DIR],
      keepCase: false,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
    },
  },
}
