import 'reflect-metadata';
import { BadRequestException, ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Permission } from '@bookorbit/types';
import type { RequestUser } from '../../common/types/request-user';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { PermissionService } from '../../common/services/permission.service';
import { AUDITABLE_KEY, type AuditRequest, type AuditableOptions } from '../../common/decorators/auditable.decorator';
import { BookRequestAdminController } from './book-request-admin.controller';
import { BookRequestSelfFulfilController } from './book-request-self-fulfil.controller';

describe.each([BookRequestAdminController, BookRequestSelfFulfilController])('%s audiobook combining', (Controller) => {
  const service = { assertCanFulfil: vi.fn(), getOne: vi.fn() };
  const imports = { importCombinedUnits: vi.fn() };
  let controller: BookRequestAdminController | BookRequestSelfFulfilController;
  const user = { id: 3, isSuperuser: false, permissions: [] } as unknown as RequestUser;

  beforeEach(async () => {
    vi.resetAllMocks();
    service.getOne.mockResolvedValue({ id: 7, status: 'importing', download: { id: 11 } });
    const module = await Test.createTestingModule({
      providers: [
        {
          provide: Controller,
          useFactory: () =>
            new Controller(service as never, {} as never, {} as never, {} as never, imports as never, {} as never, {} as never, {} as never),
        },
      ],
    }).compile();
    controller = module.get(Controller);
  });

  it('exposes the matching POST route behind the existing fulfilment permissions', () => {
    const handler = Controller.prototype.combineReleaseUnits;
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(':id/downloads/:downloadId/combine-units');
    expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(1);
    const audit: AuditableOptions = Reflect.getMetadata(AUDITABLE_KEY, handler);
    expect(audit.getResourceId!({ params: { id: '7' } } as AuditRequest, undefined)).toBe(7);
    const guard = new PermissionGuard(new Reflector(), new PermissionService());
    const context = {
      getHandler: () => handler,
      getClass: () => Controller,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    user.permissions =
      Controller === BookRequestAdminController ? [Permission.ManageBookRequests] : [Permission.BookRequestAccess, Permission.BookRequestSelfFulfill];
    expect(guard.canActivate(context)).toBe(true);
    user.permissions = [];
  });

  it('checks access before importing and returns the request shape the client expects', async () => {
    const result = await controller.combineReleaseUnits(7, 11, { unitIndices: [5, 0, 3] }, user);
    expect(service.assertCanFulfil).toHaveBeenCalledWith(7, user);
    expect(imports.importCombinedUnits).toHaveBeenCalledWith(7, 11, [5, 0, 3]);
    expect(service.assertCanFulfil.mock.invocationCallOrder[0]).toBeLessThan(imports.importCombinedUnits.mock.invocationCallOrder[0]!);
    expect(service.getOne).toHaveBeenCalledWith(7, user);
    expect(result).toEqual({ id: 7, status: 'importing', download: { id: 11 } });
  });

  it("does not import another user's request when ownership checks refuse access", async () => {
    service.assertCanFulfil.mockRejectedValue(new ForbiddenException());
    await expect(controller.combineReleaseUnits(7, 11, { unitIndices: [0, 1] }, user)).rejects.toBeInstanceOf(ForbiddenException);
    expect(imports.importCombinedUnits).not.toHaveBeenCalled();
    expect(service.getOne).not.toHaveBeenCalled();
  });

  it('returns an import failure without presenting a successful updated request', async () => {
    imports.importCombinedUnits.mockRejectedValue(new BadRequestException('Part missing'));
    await expect(controller.combineReleaseUnits(7, 11, { unitIndices: [0, 1] }, user)).rejects.toBeInstanceOf(BadRequestException);
    expect(service.getOne).not.toHaveBeenCalled();
  });
});
