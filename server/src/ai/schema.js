// مدقق مخطط JSON صغير: يكفي لعقود الـ AI بدون مكتبات خارجية
export function validate(value, schema, path = '$') {
  const errors = [];
  const walk = (val, sch, p) => {
    if (!sch) return;
    if (sch.enum && !sch.enum.includes(val)) errors.push(`${p}: لازم يكون واحد من ${sch.enum.join('|')}`);
    switch (sch.type) {
      case 'object': {
        if (val === null || typeof val !== 'object' || Array.isArray(val)) { errors.push(`${p}: لازم object`); return; }
        for (const key of sch.required || []) if (!(key in val)) errors.push(`${p}.${key}: مطلوب`);
        for (const [key, sub] of Object.entries(sch.properties || {})) {
          if (key in val && val[key] !== null && val[key] !== undefined) walk(val[key], sub, `${p}.${key}`);
        }
        if (sch.additionalProperties === false) {
          for (const key of Object.keys(val)) if (!(sch.properties || {})[key]) errors.push(`${p}.${key}: غير مسموح`);
        }
        break;
      }
      case 'array': {
        if (!Array.isArray(val)) { errors.push(`${p}: لازم array`); return; }
        if (sch.maxItems != null && val.length > sch.maxItems) errors.push(`${p}: الحد الأقصى ${sch.maxItems} عنصر`);
        val.forEach((item, i) => walk(item, sch.items, `${p}[${i}]`));
        break;
      }
      case 'string': {
        if (typeof val !== 'string') { errors.push(`${p}: لازم نص`); return; }
        if (sch.maxLength != null && val.length > sch.maxLength) errors.push(`${p}: أطول من ${sch.maxLength} حرف`);
        if (sch.minLength != null && val.length < sch.minLength) errors.push(`${p}: أقصر من ${sch.minLength} حرف`);
        if (sch.pattern && !new RegExp(sch.pattern).test(val)) errors.push(`${p}: صيغة غير صحيحة`);
        break;
      }
      case 'number': case 'integer': {
        if (typeof val !== 'number' || Number.isNaN(val)) { errors.push(`${p}: لازم رقم`); return; }
        if (sch.type === 'integer' && !Number.isInteger(val)) errors.push(`${p}: لازم رقم صحيح`);
        break;
      }
      case 'boolean': {
        if (typeof val !== 'boolean') errors.push(`${p}: لازم true/false`);
        break;
      }
      default: break;
    }
  };
  walk(value, schema, path);
  return { valid: errors.length === 0, errors };
}
