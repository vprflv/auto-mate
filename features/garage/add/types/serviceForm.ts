import { PartCategory, ServicePart } from '@/types';
import { FluidCategory } from '@/types/oil';
import {PartAxle, PartSide} from "@/types/partInstallation";
import { createClientId } from '@/lib/createClientId';

export type PartForm = {
    id: string;
    preparationItemId?: string;
    axle: PartAxle | '';
    side: PartSide | '';
    oemNumber: string;
    brand: string;
    name: string;
    quantity: string;
    volume?: string;
    fillCapacity?: string;
    spec?: string;
    itemType: ServicePart['itemType'];
    fluidCategory: FluidCategory;
    partCategory: PartCategory;
    subcategory: string;
};

export function createEmptyPart(): PartForm {
    return {
        id: createClientId(),
        axle: '',
        side: '',
        oemNumber: '',
        brand: '',
        name: '',
        quantity: '1',
        itemType: 'part',
        fluidCategory: 'engineOil',
        partCategory: 'filters',
        subcategory: 'oil',
    };
}
