export function wholeBotTemplate(packed, shared) {
    const files = {};
    for (const [name, text] of Object.entries(packed.files)) {
        const whole = typeof text === 'string' ? text : shared[text.shared];
        if (whole === undefined)
            throw new Error(`The file ${name} of ${packed.template} is missing in the package hoody-sdk.`);
        files[name] = whole;
    }
    return { ...packed, files };
}
