export var NamePriority;
(function (NamePriority) {
    NamePriority[NamePriority["UNKNOWN"] = 0] = "UNKNOWN";
    NamePriority[NamePriority["PHONE_OR_FALLBACK"] = 1] = "PHONE_OR_FALLBACK";
    NamePriority[NamePriority["CHAT_NAME"] = 2] = "CHAT_NAME";
    NamePriority[NamePriority["PUSH_NAME"] = 3] = "PUSH_NAME";
    NamePriority[NamePriority["VERIFIED_NAME"] = 4] = "VERIFIED_NAME";
    NamePriority[NamePriority["CONTACT_NAME"] = 5] = "CONTACT_NAME";
})(NamePriority || (NamePriority = {}));
