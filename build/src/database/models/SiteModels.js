"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SiteLeadModel = exports.SiteFaqModel = exports.SiteTestimonialModel = exports.SiteProductModel = exports.SiteConfigModel = void 0;
const sequelize_1 = require("sequelize");
const db_1 = require("../db");
/**
 * Configuração Geral do Website Institucional
 */
class SiteConfigModel extends sequelize_1.Model {
}
exports.SiteConfigModel = SiteConfigModel;
SiteConfigModel.init({
    id: {
        type: sequelize_1.DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
    },
    companyId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
    companyName: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: false,
        defaultValue: "Clack Microcrédito, EI",
    },
    tagline: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
        defaultValue: "Soluções Financeiras Rápidas, Transparentes e Acessíveis em Moçambique",
    },
    heroTitle: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: false,
        defaultValue: "Crédito Rápido e Seguro para Realizar os Seus Planos",
    },
    heroSubtitle: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
        defaultValue: "Financiamento flexível para comerciantes, empreendedores e famílias em Moçambique. Simule agora e receba os fundos em menos de 24 horas via M-Pesa, e-Mola ou transferência bancária.",
    },
    heroBadge: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: true,
        defaultValue: "Instituição Licenciada e Confiável em Moçambique",
    },
    heroPrimaryCtaText: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "Simular Crédito",
    },
    heroPrimaryCtaLink: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "#simulador",
    },
    heroSecondaryCtaText: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "Falar no WhatsApp",
    },
    heroSecondaryCtaLink: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "https://wa.me/258848353816",
    },
    heroImageUrl: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
    },
    statClients: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "+2.500",
    },
    statClientsLabel: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "Clientes Satisfeitos",
    },
    statDisbursed: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "+45M MZN",
    },
    statDisbursedLabel: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "Crédito Concedido",
    },
    statApproval: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "24 Horas",
    },
    statApprovalLabel: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "Aprovação Rápida",
    },
    statSatisfaction: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "98%",
    },
    statSatisfactionLabel: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
        defaultValue: "Taxa de Satisfação",
    },
    phone: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "258842724906",
    },
    phoneSecondary: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "+258 84 272 4906",
    },
    whatsapp: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "258842724906",
    },
    email: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: true,
        defaultValue: "contacto@clackmicrocredito.com",
    },
    address: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
        defaultValue: "Av. 25 de Setembro, Maputo, Moçambique",
    },
    workingHours: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: true,
        defaultValue: "Segunda a Sexta: 08:00 - 17:00 | Sábado: 08:00 - 12:30",
    },
    mapUrl: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    facebookUrl: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
        defaultValue: "https://facebook.com/clackmicrocredito",
    },
    instagramUrl: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
        defaultValue: "https://instagram.com/clackmicrocredito",
    },
    linkedinUrl: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
    },
    aboutHistory: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    aboutMission: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    aboutVision: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    aboutValues: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    defaultInterestRate: {
        type: sequelize_1.DataTypes.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 15.0,
    },
    minAmount: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 1000.0,
    },
    maxAmount: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 300000.0,
    },
    minTerm: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
    maxTerm: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 12,
    },
    sectionsEnabled: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
        defaultValue: JSON.stringify({
            hero: true,
            stats: true,
            about: true,
            products: true,
            simulator: true,
            steps: true,
            requirements: true,
            testimonials: true,
            faq: true,
            contact: true,
        }),
    },
    isMaintenance: {
        type: sequelize_1.DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    },
    maintenanceTitle: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
        defaultValue: "Website Temporariamente Indisponível",
    },
    maintenanceMessage: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
        defaultValue: "Estamos a realizar trabalhos de manutenção e melhorias na nossa plataforma para melhor lhe servir. Estaremos de volta em breve.",
    },
    maintenanceUntil: {
        type: sequelize_1.DataTypes.DATE,
        allowNull: true,
    },
    metaTitle: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
        defaultValue: "Clack Microcrédito, EI | Crédito Rápido e Seguro em Moçambique",
    },
    metaDescription: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
        defaultValue: "Microcrédito acessível em Moçambique. Empréstimos para negócios, emergências e consumo pessoal com aprovação em 24h e desembolso via M-Pesa ou banco.",
    },
    metaKeywords: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
        defaultValue: "microcrédito moçambique, empréstimo rápido maputo, crédito pessoal mpesa, financiamento pme",
    },
}, {
    sequelize: db_1.db,
    tableName: "site_configs",
    timestamps: true,
});
/**
 * Produtos de Crédito do Website
 */
class SiteProductModel extends sequelize_1.Model {
}
exports.SiteProductModel = SiteProductModel;
SiteProductModel.init({
    id: {
        type: sequelize_1.DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
    },
    companyId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
    slug: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: false,
    },
    title: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: false,
    },
    badge: {
        type: sequelize_1.DataTypes.STRING(80),
        allowNull: true,
    },
    summary: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: false,
    },
    description: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    minAmount: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 1000,
    },
    maxAmount: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: false,
        defaultValue: 100000,
    },
    minTerm: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
    maxTerm: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 12,
    },
    termType: {
        type: sequelize_1.DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "MESES",
    },
    interestRate: {
        type: sequelize_1.DataTypes.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 15.0,
    },
    requirements: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    benefits: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    icon: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: true,
        defaultValue: "payments",
    },
    imageUrl: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
    },
    featured: {
        type: sequelize_1.DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    },
    isActive: {
        type: sequelize_1.DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
    },
    sortOrder: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
    },
}, {
    sequelize: db_1.db,
    tableName: "site_produtos",
    timestamps: true,
});
/**
 * Depoimentos de Clientes
 */
class SiteTestimonialModel extends sequelize_1.Model {
}
exports.SiteTestimonialModel = SiteTestimonialModel;
SiteTestimonialModel.init({
    id: {
        type: sequelize_1.DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
    },
    companyId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
    clientName: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: false,
    },
    clientRole: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: false,
    },
    clientLocation: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
    },
    avatarUrl: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
    },
    rating: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 5,
    },
    comment: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: false,
    },
    productType: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
    },
    isActive: {
        type: sequelize_1.DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
    },
    sortOrder: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
    },
}, {
    sequelize: db_1.db,
    tableName: "site_depoimentos",
    timestamps: true,
});
/**
 * Perguntas Frequentes (FAQ)
 */
class SiteFaqModel extends sequelize_1.Model {
}
exports.SiteFaqModel = SiteFaqModel;
SiteFaqModel.init({
    id: {
        type: sequelize_1.DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
    },
    companyId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
    category: {
        type: sequelize_1.DataTypes.STRING(80),
        allowNull: false,
        defaultValue: "Geral",
    },
    question: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: false,
    },
    answer: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: false,
    },
    isActive: {
        type: sequelize_1.DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
    },
    sortOrder: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
    },
}, {
    sequelize: db_1.db,
    tableName: "site_faqs",
    timestamps: true,
});
/**
 * Pedidos e Leads Recebidos pelo Website
 */
class SiteLeadModel extends sequelize_1.Model {
}
exports.SiteLeadModel = SiteLeadModel;
SiteLeadModel.init({
    id: {
        type: sequelize_1.DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
    },
    companyId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
    },
    name: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: false,
    },
    phone: {
        type: sequelize_1.DataTypes.STRING(30),
        allowNull: false,
    },
    email: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: true,
    },
    city: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
    },
    amount: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: true,
    },
    term: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: true,
    },
    productSlug: {
        type: sequelize_1.DataTypes.STRING(100),
        allowNull: true,
    },
    message: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    source: {
        type: sequelize_1.DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "WEBSITE",
    },
    status: {
        type: sequelize_1.DataTypes.ENUM("NOVO", "EM_CONTACTO", "CONVERTIDO", "ARQUIVADO"),
        allowNull: false,
        defaultValue: "NOVO",
    },
    notes: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
}, {
    sequelize: db_1.db,
    tableName: "site_leads",
    timestamps: true,
});
