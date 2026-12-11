export const EMAIL_MAX_LENGTH = 50
export const NAME_MAX_LENGTH = 50
export const PASSWORD_PATTERN = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,}$/
export const REMEMBERED_EMAIL_KEY = 'remembered_email'

export const emptyAuthForm = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
}

export const rememberedForm = () => ({
  ...emptyAuthForm,
  email: localStorage.getItem(REMEMBERED_EMAIL_KEY) || '',
})
