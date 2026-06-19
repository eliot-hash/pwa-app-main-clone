-- Migration 1: new enum ResourceAccessLevel
-- CreateEnum
CREATE TYPE "ResourceAccessLevel" AS ENUM ('None', 'Own', 'Team', 'Organization');
